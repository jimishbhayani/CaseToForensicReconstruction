"""Download and ingest full multi-document NTSB accident dockets.

Fetches public docket item listings from ``https://web.ntsb.gov/Docket/?ntsbnumber=<ID>``
and downloads eligible primary factual PDFs and CSV telemetry directly from
``https://ntsb.box.com/shared/static/<code >.<ext>`` while skipping final or
preliminary Board conclusion reports to keep the ingested corpus blinded.

For large 1 Hz VDR CSV telemetry files (e.g. Key Bridge DCA24MM031), an optional
windowed 1-second summary text file can be generated alongside the raw files so
the full navigation sequence stays compact and citeable via ``ingest.folder``.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Iterable


DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
DEFAULT_REFERER = "https://data.ntsb.gov/"

DOCKETS = {
    "flight1549": {
        "ntsb_number": "DCA09MA026",
        "raw_dir": "data/raw/flight1549_docket",
        "out": "data/blinded/flight1549_full.txt",
        "manifest": "data/blinded/flight1549_full_manifest.json",
    },
    "keybridge": {
        "ntsb_number": "DCA24MM031",
        "raw_dir": "data/raw/keybridge_docket",
        "out": "data/blinded/keybridge_full.txt",
        "manifest": "data/blinded/keybridge_full_manifest.json",
    },
}

BLINDED_SKIP_TERMS = (
    "marine investigation report",
    "marine investigative report",
    "preliminary report",
    "investigative update",
    "probable cause",
    "aircraft accident report",
)

DOCKET_LINK_RE = re.compile(r"/s/([A-Za-z0-9]+)")


def fetch_docket_items(ntsb_number: str, timeout: int = 45) -> list[dict]:
    """Extract docket document items from embedded ``ssrDocketData`` JSON on web.ntsb.gov."""
    url = f"https://web.ntsb.gov/Docket/?ntsbnumber={ntsb_number}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": DEFAULT_USER_AGENT,
            "Referer": DEFAULT_REFERER,
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        html = resp.read().decode("utf-8", errors="replace")

    from bs4 import BeautifulSoup

    soup = BeautifulSoup(html, "html.parser")
    script = soup.find("script", id="ssrDocketData")
    if not script or not script.string:
        raise RuntimeError(f"Missing ssrDocketData JSON payload for {ntsb_number}")

    payload = json.loads(script.string)
    if not isinstance(payload, list) or not payload:
        return []
    raw_items = payload[0].get("docketItems") or []
    items: list[dict] = []
    for raw in raw_items:
        file_link = (raw.get("fileLink") or "").strip()
        file_name = (raw.get("fileName") or "").strip()
        title = (raw.get("title") or file_name).strip()
        seq = int(raw.get("sequence") or (len(items) + 1))
        ext = Path(file_link or file_name).suffix.lower() or ".pdf"
        file_type = ext.lstrip(".").upper()
        items.append(
            {
                "num": seq,
                "type": file_type,
                "ext": ext,
                "title": title,
                "file_name": file_name,
                "file_link": file_link,
                "is_ntsb_report": (raw.get("isNtsbInvestigationReport") or "").strip().lower() == "yes",
            }
        )
    return sorted(items, key=lambda x: x["num"])


def is_blinded_skip(item: dict | str) -> bool:
    if isinstance(item, dict):
        if item.get("is_ntsb_report"):
            return True
        title = item.get("title") or ""
    else:
        title = item
    low = title.lower()
    return any(term in low for term in BLINDED_SKIP_TERMS)


def safe_docket_filename(num: int, title: str, ext: str) -> str:
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", f"{num:03d}_{title}")[:90].strip("_")
    return f"{safe}{ext}"


def download_docket_files(
    items: Iterable[dict],
    out_dir: Path,
    *,
    max_workers: int = 8,
    timeout: int = 60,
    include_final_reports: bool = False,
) -> dict[str, int]:
    """Download eligible docket PDFs and CSVs concurrently from ntsb.box.com."""
    out_dir.mkdir(parents=True, exist_ok=True)
    tasks: list[tuple[str, Path, str]] = []
    skipped_blinded = 0

    for item in items:
        file_type = (item.get("type") or "").upper()
        title = item.get("title") or ""
        url = (item.get("file_link") or "").strip()
        if file_type not in ("PDF", "CSV") or not url:
            continue
        if not include_final_reports and is_blinded_skip(item):
            skipped_blinded += 1
            continue
        ext = item.get("ext") or (".csv" if file_type == "CSV" else ".pdf")
        dest = out_dir / safe_docket_filename(int(item["num"]), title, ext)
        tasks.append((url, dest, title))

    def _fetch(task: tuple[str, Path, str]) -> str:
        url, dest, _title = task
        if dest.exists() and dest.stat().st_size > 100:
            return "cached"
        req = urllib.request.Request(url, headers={"User-Agent": DEFAULT_USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = resp.read()
            if dest.suffix == ".pdf" and not data.startswith(b"%PDF"):
                return "not_pdf"
            dest.write_bytes(data)
            return "ok"
        except Exception as exc:  # pragma: no cover - network dependent
            return f"err:{type(exc).__name__}"

    counts: dict[str, int] = {"skipped_blinded": skipped_blinded, "eligible": len(tasks)}
    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        for future in as_completed([pool.submit(_fetch, t) for t in tasks]):
            status = future.result()
            counts[status] = counts.get(status, 0) + 1
    return counts


def summarize_vdr_csv(
    csv_path: Path,
    out_path: Path,
    *,
    start_utc: str | None = None,
    end_utc: str | None = None,
    max_rows: int = 2000,
) -> int:
    """Distill a multi-column VDR CSV to compact lines, optionally windowed by [start_utc, end_utc]."""
    kept_lines: list[str] = []
    with csv_path.open("r", encoding="utf-8", errors="replace", newline="") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames:
            return 0
        cols = [
            col
            for col in ("UTC Time", "Latitude", "Longitude", "SOG", "COG", "HDG", "ROT", "RSA", "RPM")
            if col in reader.fieldnames
        ]
        if "UTC Time" not in cols:
            cols = reader.fieldnames[:8]
        start_key = start_utc.strip() if start_utc else None
        end_key = end_utc.strip() if end_utc else None
        use_full_ts = bool((start_key and " " in start_key) or (end_key and " " in end_key))
        for row in reader:
            ts = (row.get("UTC Time") or row.get(cols[0]) or "").strip()
            hhmmss = ts.split()[-1] if ts else ""
            cmp_val = ts if use_full_ts else hhmmss
            if start_key and cmp_val < start_key:
                continue
            if end_key and cmp_val > end_key:
                continue
            kept_lines.append(" | ".join(f"{c}={row.get(c, '').strip()}" for c in cols if row.get(c)))
    if max_rows > 0 and len(kept_lines) > max_rows:
        step = max(1, len(kept_lines) // max_rows)
        kept_lines = kept_lines[::step][:max_rows]
    out_path.write_text("\n".join(kept_lines) + ("\n" if kept_lines else ""), encoding="utf-8")
    return len(kept_lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--case", choices=["all", *DOCKETS.keys()], default="all")
    parser.add_argument("--ntsb-number", help="Custom NTSB docket ID (requires --raw-dir)")
    parser.add_argument("--raw-dir", help="Custom output folder for downloaded docket files")
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--include-final-reports", action="store_true")
    parser.add_argument("--summarize-vdr", action="store_true", help="Generate compact *_summary.txt files for downloaded CSVs")
    parser.add_argument("--vdr-start", default=None, help="Optional UTC start HH:MM:SS for VDR CSV summarization")
    parser.add_argument("--vdr-end", default=None, help="Optional UTC end HH:MM:SS for VDR CSV summarization")
    args = parser.parse_args(argv)

    if args.ntsb_number:
        if not args.raw_dir:
            raise SystemExit("--raw-dir is required when passing --ntsb-number")
        targets = [(args.ntsb_number, args.ntsb_number, Path(args.raw_dir))]
    else:
        names = list(DOCKETS) if args.case == "all" else [args.case]
        targets = [(n, DOCKETS[n]["ntsb_number"], Path(DOCKETS[n]["raw_dir"])) for n in names]

    for label, ntsb_number, raw_dir in targets:
        print(f"[{label}] fetching docket index for {ntsb_number} ...")
        items = fetch_docket_items(ntsb_number)
        print(f"[{label}] found {len(items)} docket items; syncing to {raw_dir}")
        counts = download_docket_files(
            items,
            raw_dir,
            max_workers=args.workers,
            include_final_reports=args.include_final_reports,
        )
        print(f"[{label}] summary: {counts}")
        if args.summarize_vdr:
            for csv_file in sorted(raw_dir.glob("*.csv")):
                out_txt = csv_file.with_name(f"{csv_file.stem}_summary.txt")
                rows = summarize_vdr_csv(csv_file, out_txt, start_utc=args.vdr_start, end_utc=args.vdr_end)
                print(f"[{label}] summarized {csv_file.name} -> {out_txt.name} ({rows} rows)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

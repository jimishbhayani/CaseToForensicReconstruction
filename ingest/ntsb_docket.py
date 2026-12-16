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
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Iterable

from .common import html_to_text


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
        "summarize_fdr": True,
        "house_hearings": [
            ("CHRG-111hhrg47866", "140_House_Aviation_Hearing_2009_02_24_CHRG-111hhrg47866.txt"),
        ],
    },
    "keybridge": {
        "ntsb_number": "DCA24MM031",
        "raw_dir": "data/raw/keybridge_docket",
        "out": "data/blinded/keybridge_full.txt",
        "manifest": "data/blinded/keybridge_full_manifest.json",
        "vdr_summary": {
            "start": "01:22:00",
            "end": "01:31:00",
            "out_name": "151_VDR_0122_0131_summary.txt",
        },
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
    """Download eligible docket PDFs, CSVs and FDR ZIPs concurrently from ntsb.box.com."""
    out_dir.mkdir(parents=True, exist_ok=True)
    tasks: list[tuple[str, Path, str]] = []
    skipped_blinded = 0

    for item in items:
        file_type = (item.get("type") or "").upper()
        title = item.get("title") or ""
        url = (item.get("file_link") or "").strip()
        if file_type not in ("PDF", "CSV", "ZIP") or not url:
            continue
        if not include_final_reports and is_blinded_skip(item):
            skipped_blinded += 1
            continue
        default_ext = {"CSV": ".csv", "ZIP": ".zip"}.get(file_type, ".pdf")
        ext = item.get("ext") or default_ext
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


def _format_hms(seconds: float) -> str:
    """Format seconds since midnight as ``HH:MM:SS`` (wrapping a full day)."""
    total = int(seconds) % 86400
    return f"{total // 3600:02d}:{(total % 3600) // 60:02d}:{total % 60:02d}"


def _read_fdr_csv(csv_path: Path) -> tuple[str, list[str], list[list[str]]]:
    """Split a tabular NTSB FDR CSV into (investigation number, channels, data rows)."""
    with csv_path.open("r", encoding="utf-8", errors="replace", newline="") as handle:
        rows = list(csv.reader(handle))
    investigation = ""
    for index, row in enumerate(rows):
        if len(row) >= 2 and row[0].strip().rstrip(":").lower() == "investigation number":
            investigation = row[1].strip()
        if row and row[0].strip() == "DATA":
            if index + 1 >= len(rows):
                break
            channels = [cell.strip() for cell in rows[index + 1]]
            return investigation, channels, rows[index + 2:]
    raise ValueError(f"{csv_path}: no DATA header row found")


def extract_fdr_csv_1hz(
    csv_path: Path,
    *,
    max_seconds: int | None = None,
) -> tuple[str, list[str]]:
    """Distill a sparse NTSB tabular FDR CSV into 1 Hz latest-value lines.

    The NTSB attachment is a sparse high-rate table: a preamble, a ``DATA``
    marker, one header row of channel names, then rows that only fill the
    columns that changed.  For each whole second the last non-empty value of
    every channel seen during that second is kept, producing one compact,
    citeable line such as ``15:27:11: Airspeed Ind=214.0, Altitude Press=2812, ...``.

    Returns ``(investigation_number, lines)``.
    """
    investigation, channels, data_rows = _read_fdr_csv(csv_path)
    lines: list[str] = []
    latest: dict[str, str] = {}
    current_second: int | None = None

    def flush() -> None:
        nonlocal current_second
        if current_second is None:
            return
        body = ", ".join(f"{name}={value}" for name, value in sorted(latest.items()))
        if body:
            lines.append(f"{_format_hms(current_second)}: {body}")
        current_second = None

    for row in data_rows:
        if not row or not row[0].strip():
            continue
        try:
            timestamp = float(row[0])
        except ValueError:
            continue
        second = int(timestamp)
        if second != current_second:
            flush()
            latest = {}
            current_second = second
            if max_seconds is not None and len(lines) >= max_seconds:
                break
        for index, value in enumerate(row[1:], start=1):
            value = value.strip()
            if value and index < len(channels):
                latest[channels[index]] = value
    else:
        flush()

    if max_seconds is not None:
        lines = lines[:max_seconds]
    return investigation, lines


def summarize_fdr_csv_1hz(
    csv_path: Path,
    out_path: Path,
    *,
    doc_label: str = "FDR 10B Attachment 1",
    max_seconds: int | None = None,
) -> int:
    """Write a 1 Hz FDR telemetry summary and return its line count."""
    investigation, lines = extract_fdr_csv_1hz(csv_path, max_seconds=max_seconds)
    start = lines[0].split(": ", 1)[0] if lines else "??:??:??"
    end = lines[-1].split(": ", 1)[0] if lines else "??:??:??"
    prefix = f"NTSB {investigation} {doc_label}".replace("  ", " ").strip()
    header = f"{prefix} - 1-Second Multi-Channel Telemetry ({start} to {end} EST)"
    out_path.write_text("\n".join([header, *lines]) + "\n", encoding="utf-8")
    return len(lines)


def summarize_fdr_archives(
    raw_dir: Path,
    *,
    out_name: str = "099_FDR_10B_1Hz_telemetry.txt",
    doc_label: str = "FDR 10B Attachment 1",
) -> Path | None:
    """Extract tabular FDR CSVs from downloaded ``.zip`` attachments and summarize them.

    NTSB publishes some FDR tabular attachments as a ZIP of CSVs.  The first
    CSV member is distilled to ``raw_dir/out_name`` (1 Hz, latest value per
    second).  Returns the written path, or ``None`` when no archive/CSV exists.
    """
    csv_member: tuple[Path, str] | None = None
    for zip_path in sorted(raw_dir.glob("*.zip")):
        with zipfile.ZipFile(zip_path) as archive:
            for member in archive.namelist():
                if member.lower().endswith(".csv") and not member.startswith("__MACOSX/"):
                    csv_member = (zip_path, member)
                    break
        if csv_member:
            break
    if csv_member is None:
        direct = sorted(raw_dir.glob("*.csv"))
        if not direct:
            return None
        csv_path = direct[0]
    else:
        zip_path, member = csv_member
        with zipfile.ZipFile(zip_path) as archive:
            extracted = raw_dir / Path(member).name
            extracted.write_bytes(archive.read(member))
        csv_path = extracted

    out_path = raw_dir / out_name
    summarize_fdr_csv_1hz(csv_path, out_path, doc_label=doc_label)
    return out_path


DEFAULT_HOUSE_HEARING_URL = "https://www.govinfo.gov/content/pkg/{package}/html/{package}.htm"


def fetch_house_hearing(
    package_id: str,
    out_path: Path,
    *,
    url: str | None = None,
    html_path: Path | None = None,
    selector: str = "body",
    timeout: int = 60,
) -> Path:
    """Fetch a GPO House hearing and write it as plain text.

    ``package_id`` is a GovInfo package such as ``CHRG-111hhrg47866``.  Pass
    ``html_path`` to convert an already-downloaded page instead of fetching it.
    """
    if html_path is not None:
        html = html_path.read_text(encoding="utf-8", errors="replace")
    else:
        target = (url or DEFAULT_HOUSE_HEARING_URL).format(package=package_id)
        req = urllib.request.Request(target, headers={"User-Agent": DEFAULT_USER_AGENT})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            html = resp.read().decode("utf-8", errors="replace")

    from bs4 import BeautifulSoup

    soup = BeautifulSoup(html, "html.parser")
    pre = soup.find("pre")
    if pre is not None:
        # GPO hearings are a <pre> transcript: keep the title and verbatim
        # lines, trimming trailing whitespace and dropping blank lines.
        title = soup.title.get_text() if soup.title else ""
        body = "\n".join(line.rstrip() for line in pre.get_text().splitlines() if line.strip())
        text = f"{title}\n{body}".strip("\n") if title else body
    else:
        text = html_to_text(html, selector=selector)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(text + ("\n" if text and not text.endswith("\n") else ""), encoding="utf-8")
    return out_path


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
    parser.add_argument(
        "--summarize-fdr",
        action="store_true",
        help="Distill downloaded FDR ZIP/CSV attachments into a 1 Hz telemetry TXT",
    )
    parser.add_argument(
        "--fdr-out",
        default="099_FDR_10B_1Hz_telemetry.txt",
        help="Output filename for the 1 Hz FDR telemetry summary",
    )
    parser.add_argument(
        "--house-hearing",
        action="append",
        default=[],
        metavar="PACKAGE",
        help="Fetch a GPO House hearing package (e.g. CHRG-111hhrg47866) as plain text",
    )
    parser.add_argument(
        "--house-hearing-out",
        default=None,
        help="Output path for --house-hearing (default <raw-dir>/140_House_Aviation_Hearing_<PACKAGE>.txt)",
    )
    parser.add_argument(
        "--skip-supplements",
        action="store_true",
        help="Skip docket-configured FDR/VDR summaries and congressional hearings",
    )
    args = parser.parse_args(argv)

    if args.ntsb_number:
        if not args.raw_dir:
            raise SystemExit("--raw-dir is required when passing --ntsb-number")
        targets = [(args.ntsb_number, {"ntsb_number": args.ntsb_number, "raw_dir": args.raw_dir})]
    else:
        names = list(DOCKETS) if args.case == "all" else [args.case]
        targets = [(n, DOCKETS[n]) for n in names]

    for label, cfg in targets:
        ntsb_number = cfg["ntsb_number"]
        raw_dir = Path(cfg["raw_dir"])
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

        vdr_cfg = None if args.skip_supplements else cfg.get("vdr_summary")
        if args.summarize_vdr or vdr_cfg:
            vdr_start = args.vdr_start if args.vdr_start is not None else (vdr_cfg or {}).get("start")
            vdr_end = args.vdr_end if args.vdr_end is not None else (vdr_cfg or {}).get("end")
            csv_files = sorted(raw_dir.glob("*.csv"))
            for idx, csv_file in enumerate(csv_files):
                out_name = (vdr_cfg or {}).get("out_name") if idx == 0 else None
                out_txt = raw_dir / out_name if out_name else csv_file.with_name(f"{csv_file.stem}_summary.txt")
                rows = summarize_vdr_csv(csv_file, out_txt, start_utc=vdr_start, end_utc=vdr_end)
                print(f"[{label}] summarized {csv_file.name} -> {out_txt.name} ({rows} rows)")

        do_fdr = args.summarize_fdr or (not args.skip_supplements and bool(cfg.get("summarize_fdr")))
        if do_fdr:
            fdr_out = summarize_fdr_archives(raw_dir, out_name=args.fdr_out)
            print(f"[{label}] FDR 1 Hz summary: {fdr_out}")

        hearings: list[tuple[str, Path]] = []
        if not args.skip_supplements:
            for pkg, filename in cfg.get("house_hearings") or []:
                hearings.append((pkg, raw_dir / filename))
        for package in args.house_hearing:
            hearing_out = Path(
                args.house_hearing_out
                or raw_dir / f"140_House_Aviation_Hearing_{package}.txt"
            )
            hearings.append((package, hearing_out))
        for package, hearing_out in hearings:
            fetch_house_hearing(package, hearing_out)
            print(f"[{label}] House hearing {package} -> {hearing_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Turn NTSB accident reports into blinded factual-information corpora.

Only raw factual material is kept:

* ``1. Factual Information`` (including CVR/ATC/VDR and witness material)
* ``Appendixes`` (CVR transcripts, witness lists, diagrams, timeline data, ...)

Everything that carries the Board's interpretation is stripped: the front
matter/executive summary, ``2. Analysis``, ``3. Conclusions`` (findings and
probable cause), ``4. Recommendations``, the Board Member Statement, and
trailing references.  Section boundaries come from the PDF outline, so page
ranges are exact rather than guessed from text.
"""
from __future__ import annotations

import argparse
import hashlib
import re
from dataclasses import dataclass
from pathlib import Path

from pypdf import PdfReader

from .common import DEFAULT_MAX_TOKENS, build_manifest, ingest_pages, write_corpus, write_json

REPORTS = {
    "flight1549": {
        "pdf": "data/raw/AAR1003_flight1549.pdf",
        "case_id": "flight1549",
        "doc_id": "NTSB-AAR-1003",
        "title": "NTSB AAR-10/03 - US Airways Flight 1549, ditching on the Hudson River",
        "out": "data/blinded/flight1549.txt",
        "manifest": "data/blinded/flight1549_manifest.json",
    },
    "keybridge": {
        "pdf": "data/raw/MIR2540_keybridge.pdf",
        "case_id": "keybridge",
        "doc_id": "NTSB-MIR-2540",
        "title": "NTSB MIR-25/40 - Contact of Containership Dali with Francis Scott Key Bridge",
        "out": "data/blinded/keybridge.txt",
        "manifest": "data/blinded/keybridge_manifest.json",
    },
}

FACTUAL = re.compile(r"^1\.?\s+Factual Information\b", re.IGNORECASE)
ANALYSIS = re.compile(r"^2\.?\s+Analysis\b", re.IGNORECASE)
CONCLUSIONS = re.compile(r"^3\.?\s+Conclusions\b", re.IGNORECASE)
RECOMMENDATIONS = re.compile(r"^4\.?\s+(Safety\s+)?Recommendations\b", re.IGNORECASE)
APPENDIXES = re.compile(r"^(5\.?\s+)?(Appendix|Appendices|Appendixes)$", re.IGNORECASE)
REFERENCES = re.compile(r"^References$", re.IGNORECASE)
BOARD_STATEMENT = re.compile(r"^Board Member Statement\b", re.IGNORECASE)


@dataclass
class OutlineEntry:
    title: str
    page: int  # 0-based PDF page index
    depth: int


def flatten_outline(reader: PdfReader) -> list[OutlineEntry]:
    entries: list[OutlineEntry] = []

    def walk(items, depth: int = 0) -> None:
        for item in items:
            if isinstance(item, list):
                walk(item, depth + 1)
                continue
            title = (getattr(item, "title", "") or "").strip()
            try:
                page = reader.get_destination_page_number(item)
            except Exception:
                page = None
            if page is not None and page >= 0:
                entries.append(OutlineEntry(title=title, page=page, depth=depth))

    walk(reader.outline)
    return entries


def find_section(
    entries: list[OutlineEntry], pattern: re.Pattern, after: int = -1
) -> OutlineEntry | None:
    for entry in entries:
        if entry.page > after and pattern.match(entry.title):
            return entry
    return None


def _merge_ranges(ranges: list[tuple[int, int]]) -> list[tuple[int, int]]:
    merged: list[tuple[int, int]] = []
    for start, end in sorted(ranges):
        if end <= start:
            continue
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return merged


def compute_keep_ranges(entries: list[OutlineEntry], page_count: int) -> dict:
    factual = find_section(entries, FACTUAL)
    analysis = find_section(entries, ANALYSIS)
    conclusions = find_section(entries, CONCLUSIONS)
    recommendations = find_section(entries, RECOMMENDATIONS)
    appendixes = find_section(entries, APPENDIXES, after=(analysis.page if analysis else -1))
    references = find_section(entries, REFERENCES, after=(appendixes.page if appendixes else -1))

    ranges: list[tuple[int, int]] = []
    if factual:
        boundaries = [e.page for e in (analysis, conclusions, recommendations) if e and e.page > factual.page]
        ranges.append((factual.page, min(boundaries) if boundaries else page_count))
    if appendixes:
        end = references.page if references and references.page > appendixes.page else page_count
        ranges.append((appendixes.page, end))

    return {
        "ranges": _merge_ranges(ranges),
        "factual": factual,
        "analysis": analysis,
        "conclusions": conclusions,
        "recommendations": recommendations,
        "appendixes": appendixes,
        "references": references,
    }


def _complement(ranges: list[tuple[int, int]], page_count: int) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    cursor = 0
    for start, end in ranges:
        if cursor < start:
            out.append((cursor, start))
        cursor = max(cursor, end)
    if cursor < page_count:
        out.append((cursor, page_count))
    return out


def _range_entry(start: int, end: int) -> dict:
    return {
        "start_page_index": start,
        "end_page_index_exclusive": end,
        "pages": end - start,
        "pdf_pages": f"{start + 1}-{end}" if end - start > 1 else f"{start + 1}",
    }


def build_report(pdf_path: Path, case_id: str, doc_id: str, title: str, max_tokens: int) -> tuple:
    reader = PdfReader(str(pdf_path))
    page_count = len(reader.pages)
    entries = flatten_outline(reader)
    info = compute_keep_ranges(entries, page_count)
    ranges: list[tuple[int, int]] = info["ranges"]
    if not ranges:
        raise RuntimeError(f"Could not locate a Factual Information/Appendixes section in {pdf_path}")

    kept = {page for start, end in ranges for page in range(start, end)}
    pages: list[tuple[int, str]] = []
    for index in range(page_count):
        if index not in kept:
            continue
        text = reader.pages[index].extract_text() or ""
        if text.strip():
            pages.append((index + 1, text))  # 1-based PDF page as LOC

    if not pages:
        raise RuntimeError(f"No extractable text in the kept sections of {pdf_path}")

    doc = ingest_pages(
        doc_id,
        title,
        pages,
        max_tokens=max_tokens,
        meta={
            "source_pdf": str(pdf_path),
            "loc_unit": "pdf_page",
            "kept_pages": len(pages),
            "pdf_pages": page_count,
        },
    )

    stripped_ranges = _complement(ranges, page_count)
    kept_sections = sorted(
        {e.title for e in entries if e.depth <= 1 and any(s <= e.page < t for s, t in ranges)}
    )
    stripped_sections = sorted(
        {
            e.title
            for e in entries
            if e.depth <= 1 and any(s <= e.page < t for s, t in stripped_ranges)
        }
    )
    policy = {
        "include": ["1. Factual Information", "Appendixes (CVR/ATC/VDR/witness records, diagrams, timelines)"],
        "strip": [
            "front matter and executive summary",
            "2. Analysis",
            "3. Conclusions (findings, probable cause)",
            "4. Safety Recommendations",
            "Board Member Statement",
            "trailing references / accident summary",
        ],
        "method": "PDF outline section boundaries; pages outside kept ranges are dropped",
        "blinding": "Only raw factual records and appendices are retained.",
    }
    digest = hashlib.sha256(pdf_path.read_bytes()).hexdigest()
    manifest = build_manifest(
        case_id,
        [doc],
        source=str(pdf_path),
        policy=policy,
        extra={
            "source_sha256": digest,
            "pdf_pages": page_count,
            "kept_page_ranges": [_range_entry(s, e) for s, e in ranges],
            "stripped_page_ranges": [_range_entry(s, e) for s, e in stripped_ranges],
            "kept_sections": kept_sections,
            "stripped_sections": stripped_sections,
            "outline_sections": [
                {
                    "title": entry.title,
                    "pdf_page": entry.page + 1,
                    "depth": entry.depth,
                    "kept": entry.page in kept,
                }
                for entry in entries
                if entry.depth <= 1
            ],
        },
    )
    return doc, manifest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--report", choices=["all", *REPORTS.keys()], default="all")
    parser.add_argument("--raw-dir", default="data/raw", help="where the source PDFs live")
    parser.add_argument("--out-dir", default="data/blinded", help="where corpora/manifests are written")
    parser.add_argument("--max-tokens", type=int, default=DEFAULT_MAX_TOKENS)
    args = parser.parse_args(argv)

    selected = list(REPORTS) if args.report == "all" else [args.report]
    for name in selected:
        spec = REPORTS[name]
        pdf_path = Path(args.raw_dir) / Path(spec["pdf"]).name
        if not pdf_path.exists():
            raise SystemExit(
                f"Missing {pdf_path}. Put the NTSB PDF in {args.raw_dir}/ and re-run."
            )
        print(f"[{name}] {pdf_path}")
        doc, manifest = build_report(
            pdf_path,
            spec["case_id"],
            spec["doc_id"],
            spec["title"],
            args.max_tokens,
        )
        out_path = Path(args.out_dir) / Path(spec["out"]).name
        manifest_path = Path(args.out_dir) / Path(spec["manifest"]).name
        write_corpus(out_path, [doc])
        write_json(manifest_path, manifest)
        print(
            f"  -> {out_path}: {len(doc.chunks)} chunks, {doc.tokens} tokens, "
            f"{manifest['totals']['documents']} doc"
        )
        print(f"  -> {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

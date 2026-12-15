"""Generic ingester for any folder of .txt/.md/.pdf/.html files.

Every file becomes one document whose id is its path relative to the input
folder.  Text/HTML documents get line-range anchors, PDFs get page anchors, and
a manifest records provenance and token counts alongside the blinded corpus.
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

from pypdf import PdfReader

from .common import (
    DEFAULT_MAX_TOKENS,
    build_manifest,
    count_tokens,
    html_to_text,
    ingest_pages,
    ingest_text,
    write_corpus,
    write_json,
)

TEXT_SUFFIXES = {".txt", ".md", ".markdown"}
HTML_SUFFIXES = {".html", ".htm"}
PDF_SUFFIXES = {".pdf"}
DEFAULT_SUFFIXES = TEXT_SUFFIXES | HTML_SUFFIXES | PDF_SUFFIXES


def collect_files(root: Path, suffixes: set[str], recursive: bool, skip: set[Path]) -> list[Path]:
    iterator = root.rglob("*") if recursive else root.glob("*")
    files = []
    for path in iterator:
        if not path.is_file() or path.suffix.lower() not in suffixes:
            continue
        if any(part.startswith(".") for part in path.relative_to(root).parts):
            continue
        if path.resolve() in skip:
            continue
        files.append(path)
    return sorted(files, key=lambda p: p.relative_to(root).as_posix())


def _read_text(path: Path) -> str:
    data = path.read_bytes()
    for encoding in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def build_folder_corpus(
    root: Path,
    *,
    case_id: str,
    suffixes: set[str],
    recursive: bool,
    html_selector: str,
    max_tokens: int,
    skip: set[Path],
) -> tuple[list, dict, list[dict]]:
    docs = []
    skipped: list[dict] = []
    for path in collect_files(root, suffixes, recursive, skip):
        rel = path.relative_to(root).as_posix()
        doc_id = rel
        suffix = path.suffix.lower()
        try:
            if suffix in PDF_SUFFIXES:
                reader = PdfReader(str(path))
                pages = []
                for index, page in enumerate(reader.pages, start=1):
                    text = page.extract_text() or ""
                    if text.strip():
                        pages.append((index, text))
                if not pages:
                    skipped.append({"path": rel, "reason": "no extractable text"})
                    continue
                doc = ingest_pages(
                    doc_id,
                    path.name,
                    pages,
                    max_tokens=max_tokens,
                    meta={"relative_path": rel, "kind": "pdf", "loc_unit": "pdf_page",
                          "source_pdf_pages": len(reader.pages)},
                )
            elif suffix in HTML_SUFFIXES:
                text = html_to_text(_read_text(path), selector=html_selector)
                if not text.strip():
                    skipped.append({"path": rel, "reason": "no readable text"})
                    continue
                doc = ingest_text(
                    doc_id,
                    path.name,
                    text,
                    max_tokens=max_tokens,
                    meta={"relative_path": rel, "kind": "html", "loc_unit": "line",
                          "html_selector": html_selector or "body"},
                )
            else:
                text = _read_text(path)
                if not text.strip():
                    skipped.append({"path": rel, "reason": "empty file"})
                    continue
                doc = ingest_text(
                    doc_id,
                    path.name,
                    text,
                    max_tokens=max_tokens,
                    meta={"relative_path": rel, "kind": suffix.lstrip("."), "loc_unit": "line"},
                )
        except Exception as exc:  # keep going: one bad file must not kill a batch
            skipped.append({"path": rel, "reason": f"{type(exc).__name__}: {exc}"})
            continue
        docs.append(doc)
    policy = {
        "include": sorted(suffixes),
        "recursive": recursive,
        "html_selector": html_selector or "body",
        "loc_unit": "line ranges for text/HTML, PDF page for PDFs",
    }
    manifest = build_manifest(
        case_id,
        docs,
        source=str(root),
        policy=policy,
        extra={"skipped": skipped, "files_skipped": len(skipped)},
    )
    return docs, manifest, skipped


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("input_dir", help="folder to ingest")
    parser.add_argument("--out", default=None, help="corpus output (default <out-dir>/<case>.txt)")
    parser.add_argument("--manifest", default=None, help="manifest output")
    parser.add_argument("--out-dir", default="data/blinded", help="default output directory")
    parser.add_argument("--case-id", default=None, help="case id (default: folder name)")
    parser.add_argument("--ext", default=None, help="comma separated suffixes, e.g. .txt,.md,.pdf,.html")
    parser.add_argument("--no-recursive", action="store_true", help="only the top level of the folder")
    parser.add_argument("--html-selector", default="", help="CSS selector for HTML main content (default: body)")
    parser.add_argument("--max-tokens", type=int, default=DEFAULT_MAX_TOKENS)
    args = parser.parse_args(argv)

    root = Path(args.input_dir)
    if not root.is_dir():
        parser.error(f"Not a directory: {root}")

    case_id = args.case_id or re.sub(r"[^A-Za-z0-9_.-]+", "-", root.resolve().name).strip("-") or "folder"
    out_path = Path(args.out or Path(args.out_dir) / f"{case_id}.txt")
    manifest_path = Path(args.manifest or Path(args.out_dir) / f"{case_id}_manifest.json")
    skip = {out_path.resolve(), manifest_path.resolve()}

    suffixes = DEFAULT_SUFFIXES
    if args.ext:
        suffixes = {
            s if s.startswith(".") else "." + s
            for s in (part.strip().lower() for part in args.ext.split(",") if part.strip())
        }

    docs, manifest, skipped = build_folder_corpus(
        root,
        case_id=case_id,
        suffixes=suffixes,
        recursive=not args.no_recursive,
        html_selector=args.html_selector,
        max_tokens=args.max_tokens,
        skip=skip,
    )
    if not docs:
        print(f"No ingestible files found in {root}")
        return 1

    text = write_corpus(out_path, docs)
    write_json(manifest_path, manifest)
    print(
        f"Ingested {len(docs)} files ({len(skipped)} skipped): "
        f"{manifest['totals']['chunks']} chunks, {manifest['totals']['tokens']} tokens "
        f"({count_tokens(text)} with anchors)"
    )
    print(f"Corpus:   {out_path}")
    print(f"Manifest: {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

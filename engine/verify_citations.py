#!/usr/bin/env python3
"""Deterministically verify every citation in a .scene.json against its corpus.

For each object containing a ``verbatim_quote`` the verifier reports:

* whether the quote occurs exactly in the document,
* whether it matches after Unicode/whitespace normalisation,
* whether the cited ``doc_id`` exists,
* whether the cited ``loc`` (line range or PDF page) overlaps the location
  where the quote was actually found.

The final verification rate counts a citation as verified only when the quote
matches (exactly or normalised) AND both doc and loc agree.  No model is
involved: the result is reproducible.

    .venv/bin/python engine/verify_citations.py examples/flight1549.scene.json
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

ANCHOR_RE = re.compile(r"^=== DOC: (?P<doc>.+?) \| LOC: (?P<loc>.+?) ===$")

_TRANSLATION = str.maketrans(
    {
        "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201b": "'",
        "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u201f": '"',
        "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-",
        "\u2014": "-", "\u2015": "-", "\u2212": "-",
        "\u2026": "...", "\u00a0": " ", "\u200b": "", "\u00ad": "",
    }
)


# ---------------------------------------------------------------------------
# Corpus model
# ---------------------------------------------------------------------------


@dataclass
class Chunk:
    doc_id: str
    loc: str
    text: str
    start: int = 0  # offset in the document text
    end: int = 0


@dataclass
class Document:
    doc_id: str
    text: str
    chunks: list[Chunk]

    def spans(self, start: int, end: int) -> list[Chunk]:
        return [chunk for chunk in self.chunks if chunk.start < end and start < chunk.end]


def parse_corpus(path: Path) -> dict[str, Document]:
    docs_raw: dict[str, list[tuple[str, str]]] = {}
    current_doc: str | None = None
    current_loc: str | None = None
    buffer: list[str] = []

    def flush() -> None:
        nonlocal buffer
        if current_doc is None or current_loc is None:
            buffer = []
            return
        while buffer and not buffer[-1].strip():
            buffer.pop()
        docs_raw.setdefault(current_doc, []).append((current_loc, "\n".join(buffer)))
        buffer = []

    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        match = ANCHOR_RE.match(line)
        if match:
            flush()
            current_doc = match.group("doc")
            current_loc = match.group("loc")
        elif current_doc is not None:
            buffer.append(line)
    flush()

    documents: dict[str, Document] = {}
    for doc_id, entries in docs_raw.items():
        chunks: list[Chunk] = []
        parts: list[str] = []
        position = 0
        for loc, text in entries:
            if parts:
                parts.append("\n")
                position += 1
            start = position
            parts.append(text)
            position += len(text)
            chunks.append(Chunk(doc_id, loc, text, start, position))
        documents[doc_id] = Document(doc_id, "".join(parts), chunks)
    return documents


# ---------------------------------------------------------------------------
# Normalisation with an offset map
# ---------------------------------------------------------------------------


def normalise_with_map(text: str) -> tuple[str, list[int]]:
    """Normalise Unicode/whitespace and remember the source index of each char."""
    out: list[str] = []
    mapping: list[int] = []
    pending_space = False
    for index, char in enumerate(text):
        normalised = unicodedata.normalize("NFKC", char).translate(_TRANSLATION)
        if not normalised:
            continue
        if normalised.isspace():
            pending_space = True
            continue
        if pending_space and out:
            out.append(" ")
            mapping.append(index)
        pending_space = False
        for piece in normalised:
            out.append(piece)
            mapping.append(index)
    return "".join(out), mapping


def normalise(text: str) -> str:
    return normalise_with_map(text)[0]


# ---------------------------------------------------------------------------
# Location parsing
# ---------------------------------------------------------------------------


@dataclass
class Loc:
    kind: str  # "page", "line", "other"
    start: int = 0
    end: int = 0
    raw: str = ""

    def overlaps(self, other: "Loc") -> bool | None:
        if self.kind != other.kind:
            return None
        if self.kind == "other":
            return self.raw.strip().casefold() == other.raw.strip().casefold()
        return self.start <= other.end and other.start <= self.end


def parse_loc(loc: str) -> Loc:
    text = (loc or "").strip()
    match = re.match(r"^p\.?\s*(\d+)(?:#\d+)?(?:\s*[-–]\s*(?:p\.?\s*)?(\d+))?$", text, re.IGNORECASE)
    if match:
        start = int(match.group(1))
        return Loc("page", start, int(match.group(2) or start), text)
    match = re.match(r"^L\s*(\d+)(?:\s*[-–]\s*L?\s*(\d+))?$", text, re.IGNORECASE)
    if match:
        start = int(match.group(1))
        return Loc("line", start, int(match.group(2) or start), text)
    return Loc("other", raw=text)


# ---------------------------------------------------------------------------
# Citation walking
# ---------------------------------------------------------------------------


def walk_citations(node: object, path: str = "") -> list[tuple[str, dict]]:
    found: list[tuple[str, dict]] = []
    if isinstance(node, dict):
        if isinstance(node.get("verbatim_quote"), str):
            found.append((path or "$", node))
        for key, value in node.items():
            child = f"{path}.{key}" if path else key
            found.extend(walk_citations(value, child))
    elif isinstance(node, list):
        for index, value in enumerate(node):
            found.extend(walk_citations(value, f"{path}[{index}]"))
    return found


# ---------------------------------------------------------------------------
# Verification
# ---------------------------------------------------------------------------


@dataclass
class Result:
    path: str
    doc_id: str
    loc: str
    quote: str
    status: str
    exact: bool = False
    normalized: bool = False
    doc_ok: bool = False
    loc_ok: bool = False
    found_locs: list[str] = field(default_factory=list)
    note: str = ""


def find_document(documents: dict[str, Document], doc_id: str) -> Document | None:
    if doc_id in documents:
        return documents[doc_id]
    folded = doc_id.casefold()
    for key, document in documents.items():
        if key.casefold() == folded:
            return document
    return None


def _occurrences(haystack: str, needle: str) -> list[int]:
    positions: list[int] = []
    start = 0
    while True:
        index = haystack.find(needle, start)
        if index < 0:
            return positions
        positions.append(index)
        start = index + 1


def verify_citation(path: str, citation: dict, documents: dict[str, Document]) -> Result:
    doc_id = str(citation.get("doc_id") or "")
    loc = str(citation.get("loc") or "")
    quote = str(citation.get("verbatim_quote") or "")
    result = Result(path=path, doc_id=doc_id, loc=loc, quote=quote, status="not_found")

    document = find_document(documents, doc_id)
    result.doc_ok = document is not None
    if document is None:
        # Still say where the quote lives, for diagnostics.
        needle = normalise(quote)
        for other in documents.values():
            if needle and needle in normalise(other.text):
                result.note = f"quote found in {other.doc_id}"
                break
        result.status = "doc_mismatch"
        return result

    spans: list[tuple[int, int]] = []
    for index in _occurrences(document.text, quote):
        spans.append((index, index + len(quote)))
    if spans:
        result.exact = True
    else:
        normalised_doc, mapping = normalise_with_map(document.text)
        needle = normalise(quote)
        if needle:
            for index in _occurrences(normalised_doc, needle):
                end = index + len(needle)
                start_src = mapping[index]
                end_src = mapping[end - 1] + 1
                spans.append((start_src, end_src))
        result.normalized = bool(spans)

    if not spans:
        result.status = "not_found"
        if len(quote.strip()) < 12:
            result.note = "very short quote"
        return result

    cited = parse_loc(loc)
    matched_locs: list[str] = []
    loc_ok = False
    for start, end in spans:
        for chunk in document.spans(start, end):
            if chunk.loc not in matched_locs:
                matched_locs.append(chunk.loc)
            overlap = cited.overlaps(parse_loc(chunk.loc))
            if overlap is True or (overlap is None and cited.raw.casefold() == chunk.loc.casefold()):
                loc_ok = True
    result.loc_ok = loc_ok
    result.found_locs = matched_locs

    if result.exact and loc_ok:
        result.status = "verified_exact"
    elif result.normalized and loc_ok:
        result.status = "verified_normalized"
    else:
        result.status = "loc_mismatch"
    if len(quote.strip()) < 12:
        result.note = "very short quote"
    return result


# ---------------------------------------------------------------------------
# Report
# ---------------------------------------------------------------------------


def summarise(results: list[Result]) -> dict:
    total = len(results)
    exact = sum(1 for r in results if r.exact)
    normalized = sum(1 for r in results if r.normalized)
    doc_ok = sum(1 for r in results if r.doc_ok)
    loc_ok = sum(1 for r in results if r.loc_ok)
    verified = sum(1 for r in results if r.status in ("verified_exact", "verified_normalized"))
    statuses: dict[str, int] = {}
    for result in results:
        statuses[result.status] = statuses.get(result.status, 0) + 1
    rate = (verified / total) if total else 0.0
    return {
        "total": total,
        "exact_quote": exact,
        "normalized_quote": normalized,
        "doc_match": doc_ok,
        "loc_match": loc_ok,
        "verified": verified,
        "verification_rate": round(rate, 4),
        "by_status": statuses,
    }


def resolve_corpus(scene_path: Path, scene: dict, explicit: str | None) -> Path | None:
    if explicit:
        return Path(explicit)
    case_meta = scene.get("case_meta") if isinstance(scene.get("case_meta"), dict) else {}
    candidates: list[Path] = []
    source = case_meta.get("source_corpus")
    if source:
        source_path = Path(source)
        candidates.extend([source_path, scene_path.parent / source_path, scene_path.parent.parent / source_path])
    case_id = case_meta.get("case_id") or scene_path.name.split(".")[0]
    candidates.extend(
        [
            Path("data/blinded") / f"{case_id}.txt",
            scene_path.parent / f"{case_id}.txt",
        ]
    )
    for candidate in candidates:
        if candidate.exists():
            return candidate
    return None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scene", help=".scene.json to verify")
    parser.add_argument("--corpus", default=None, help="blinded corpus (default: from case_meta.source_corpus)")
    parser.add_argument("--json-out", "--report", dest="json_out", default=None,
                        help="write the full per-citation report as JSON (--report is an alias)")
    parser.add_argument("--show-misses", type=int, default=5, help="print this many failing citations (0 = none)")
    parser.add_argument("--min-rate", type=float, default=None, help="exit 1 when the verification rate is below this")
    parser.add_argument("--fail-on-miss", action="store_true", help="exit 1 on any unverified citation")
    args = parser.parse_args(argv)

    scene_path = Path(args.scene)
    if not scene_path.exists():
        parser.error(f"scene not found: {scene_path}")
    scene = json.loads(scene_path.read_text(encoding="utf-8"))

    corpus_path = resolve_corpus(scene_path, scene, args.corpus)
    if corpus_path is None or not corpus_path.exists():
        parser.error("could not find the blinded corpus; pass --corpus")
    documents = parse_corpus(corpus_path)

    citations = walk_citations(scene)
    results = [verify_citation(path, citation, documents) for path, citation in citations]
    summary = summarise(results)

    print(f"Scene:  {scene_path}")
    print(f"Corpus: {corpus_path} ({len(documents)} documents)")
    print()
    total = summary["total"]
    def line(label: str, value: int) -> str:
        pct = (value / total * 100) if total else 0.0
        return f"  {label:<24} {value:>5} / {total:<5} ({pct:5.1f}%)"

    print(f"Citations found: {total}")
    print(line("exact quote match", summary["exact_quote"]))
    print(line("normalised quote match", summary["normalized_quote"]))
    print(line("doc id match", summary["doc_match"]))
    print(line("loc match", summary["loc_match"]))
    print(line("fully verified", summary["verified"]))
    print()
    print(f"VERIFICATION RATE: {summary['verification_rate'] * 100:.1f}% ({summary['verified']}/{total})")
    print("By status: " + ", ".join(f"{k}={v}" for k, v in sorted(summary["by_status"].items())))

    if args.show_misses:
        misses = [r for r in results if r.status not in ("verified_exact", "verified_normalized")]
        if misses:
            print()
            print(f"First {min(len(misses), args.show_misses)} unverified citation(s):")
            for result in misses[: args.show_misses]:
                print(f"  [{result.status}] {result.path}")
                print(f"    doc={result.doc_id!r} loc={result.loc!r} found_loc={result.found_locs[:4]!r}")
                quote = result.quote.replace("\n", " ")
                print(f"    quote: {quote[:220]!r}{'...' if len(quote) > 220 else ''}")
                if result.note:
                    print(f"    note: {result.note}")

    if args.json_out:
        payload = {
            "scene": str(scene_path),
            "corpus": str(corpus_path),
            "summary": summary,
            "results": [
                {
                    "path": r.path,
                    "doc_id": r.doc_id,
                    "loc": r.loc,
                    "quote": r.quote,
                    "status": r.status,
                    "exact": r.exact,
                    "normalized": r.normalized,
                    "doc_ok": r.doc_ok,
                    "loc_ok": r.loc_ok,
                    "found_locs": r.found_locs,
                    "note": r.note,
                }
                for r in results
            ],
        }
        Path(args.json_out).write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Report: {args.json_out}")

    threshold = 1.0 if args.fail_on_miss else args.min_rate
    if threshold is not None and summary["verification_rate"] < threshold:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Shared helpers for the ingest pipeline.

The blinded corpus format is a sequence of anchored chunks::

    === DOC: BOT-D02 | LOC: L1-L120 ===
    <verbatim text>

Every chunk carries a document id and a location that can be checked
deterministically against the source: a line range for HTML/text documents,
a page number for PDFs.  The same anchors are what the engine asks the model
to cite, so the verifier in ``engine/verify_citations.py`` can audit every
quote without any fuzzy retrieval.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable, Sequence

import tiktoken

ANCHOR_RE = re.compile(r"^=== DOC: (?P<doc>.+?) \| LOC: (?P<loc>.+?) ===$", re.MULTILINE)
DEFAULT_ENCODING = "cl100k_base"
DEFAULT_MAX_TOKENS = 1800
DEFAULT_OVERLAP_LINES = 0

_ENCODERS: dict[str, tiktoken.Encoding] = {}


def get_encoder(name: str = DEFAULT_ENCODING) -> tiktoken.Encoding:
    if name not in _ENCODERS:
        _ENCODERS[name] = tiktoken.get_encoding(name)
    return _ENCODERS[name]


def count_tokens(text: str, encoding: str = DEFAULT_ENCODING) -> int:
    """Count tokens with tiktoken (``cl100k_base`` by default)."""
    if not text:
        return 0
    return len(get_encoder(encoding).encode(text))


def sanitize_anchor_field(value: str) -> str:
    """Make a value safe for the one-line ``DOC | LOC`` anchor."""
    value = re.sub(r"[\r\n\t]+", " ", str(value))
    value = value.replace("|", "/")
    return re.sub(r"\s+", " ", value).strip()


def format_anchor(doc_id: str, loc: str) -> str:
    return f"=== DOC: {sanitize_anchor_field(doc_id)} | LOC: {sanitize_anchor_field(loc)} ==="


def format_document(doc_id: str, loc: str, text: str) -> str:
    """Anchor + verbatim body for a single document/chunk."""
    return f"{format_anchor(doc_id, loc)}\n{text.rstrip()}"


# ---------------------------------------------------------------------------
# Chunking
# ---------------------------------------------------------------------------


def split_text_to_fit(
    text: str,
    max_tokens: int = DEFAULT_MAX_TOKENS,
    encoding: str = DEFAULT_ENCODING,
) -> list[str]:
    """Split ``text`` into pieces of at most ``max_tokens`` tokens.

    Word boundaries are preferred; a single oversized word is hard-split on
    token boundaries as a last resort.
    """
    enc = get_encoder(encoding)
    if len(enc.encode(text)) <= max_tokens:
        return [text]

    pieces: list[str] = []
    current: list[str] = []
    for word in text.split(" "):
        candidate = " ".join(current + [word])
        if current and len(enc.encode(candidate)) > max_tokens:
            pieces.append(" ".join(current))
            current = [word]
        else:
            current.append(word)
    if current:
        pieces.append(" ".join(current))

    final: list[str] = []
    for piece in pieces:
        ids = enc.encode(piece)
        if len(ids) <= max_tokens:
            final.append(piece)
            continue
        for start in range(0, len(ids), max_tokens):
            final.append(enc.decode(ids[start : start + max_tokens]))
    return [p for p in final if p]


@dataclass
class Chunk:
    """One anchored slice of a source document."""

    doc_id: str
    loc: str
    text: str
    tokens: int = 0
    start_line: int | None = None
    end_line: int | None = None
    page: int | None = None

    def __post_init__(self) -> None:
        if not self.tokens:
            self.tokens = count_tokens(self.text)

    def render(self) -> str:
        return f"{format_anchor(self.doc_id, self.loc)}\n{self.text}"


@dataclass
class IngestedDoc:
    """A parsed source document plus its anchored chunks."""

    doc_id: str
    title: str
    chunks: list[Chunk]
    meta: dict = field(default_factory=dict)

    @property
    def text(self) -> str:
        return "\n".join(c.text for c in self.chunks)

    @property
    def tokens(self) -> int:
        return sum(c.tokens for c in self.chunks)

    @property
    def chars(self) -> int:
        return sum(len(c.text) for c in self.chunks)

    def manifest_entry(self) -> dict:
        entry: dict = {
            "doc_id": self.doc_id,
            "title": self.title,
            "chunks": len(self.chunks),
            "chars": self.chars,
            "tokens": self.tokens,
        }
        entry.update(self.meta)
        return entry


def _normalise_newlines(text: str) -> str:
    return (text or "").replace("\r\n", "\n").replace("\r", "\n")


def chunk_lines(
    text: str,
    doc_id: str,
    max_tokens: int = DEFAULT_MAX_TOKENS,
    overlap_lines: int = DEFAULT_OVERLAP_LINES,
    encoding: str = DEFAULT_ENCODING,
) -> list[Chunk]:
    """Chunk a text document on line boundaries, keeping line-range anchors."""
    lines = _normalise_newlines(text).split("\n")
    units: list[tuple[int, str]] = []
    for line_no, line in enumerate(lines, start=1):
        if not line.strip():
            units.append((line_no, ""))
            continue
        for piece in split_text_to_fit(line, max_tokens, encoding):
            units.append((line_no, piece))

    chunks: list[Chunk] = []
    current: list[tuple[int, str]] = []
    current_tokens = 0

    def flush() -> None:
        nonlocal current, current_tokens
        if not current:
            return
        start = current[0][0]
        end = current[-1][0]
        body = "\n".join(piece for _, piece in current).strip("\n")
        if body.strip():
            loc = f"L{start}-L{end}" if end != start else f"L{start}"
            chunks.append(
                Chunk(doc_id, loc, body, start_line=start, end_line=end)
            )
        current = current[-overlap_lines:] if overlap_lines and len(current) > overlap_lines else []
        current_tokens = sum(count_tokens(p, encoding) for _, p in current)

    for line_no, piece in units:
        piece_tokens = count_tokens(piece, encoding)
        if current and current_tokens + piece_tokens + 1 > max_tokens:
            flush()
        current.append((line_no, piece))
        current_tokens += piece_tokens + (1 if len(current) > 1 else 0)
    flush()
    return chunks


def chunk_pages(
    pages: Iterable[tuple[int, str]],
    doc_id: str,
    max_tokens: int = DEFAULT_MAX_TOKENS,
    encoding: str = DEFAULT_ENCODING,
) -> list[Chunk]:
    """Chunk PDF pages.  Every chunk keeps the 1-based PDF page as its anchor."""
    chunks: list[Chunk] = []
    for page_no, text in pages:
        text = _normalise_newlines(text).strip("\n")
        if not text.strip():
            continue
        pieces = split_text_to_fit(text, max_tokens, encoding)
        for part_no, piece in enumerate(pieces, start=1):
            loc = f"p.{page_no}" if len(pieces) == 1 else f"p.{page_no}#{part_no}"
            chunks.append(
                Chunk(doc_id, loc, piece.strip("\n"), page=page_no)
            )
    return chunks


def ingest_text(
    doc_id: str,
    title: str,
    text: str,
    *,
    max_tokens: int = DEFAULT_MAX_TOKENS,
    overlap_lines: int = DEFAULT_OVERLAP_LINES,
    meta: dict | None = None,
) -> IngestedDoc:
    chunks = chunk_lines(text, doc_id, max_tokens=max_tokens, overlap_lines=overlap_lines)
    return IngestedDoc(doc_id=doc_id, title=title, chunks=chunks, meta=meta or {})


def ingest_pages(
    doc_id: str,
    title: str,
    pages: Sequence[tuple[int, str]],
    *,
    max_tokens: int = DEFAULT_MAX_TOKENS,
    meta: dict | None = None,
) -> IngestedDoc:
    chunks = chunk_pages(pages, doc_id, max_tokens=max_tokens)
    return IngestedDoc(doc_id=doc_id, title=title, chunks=chunks, meta=meta or {})


# ---------------------------------------------------------------------------
# Corpus + manifest output
# ---------------------------------------------------------------------------


def render_corpus(docs: Iterable[IngestedDoc]) -> str:
    chunks = [chunk for doc in docs for chunk in doc.chunks]
    if not chunks:
        return ""
    return "\n\n".join(chunk.render() for chunk in chunks) + "\n"


def write_corpus(path: str | Path, docs: Iterable[IngestedDoc]) -> str:
    docs = list(docs)
    text = render_corpus(docs)
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return text


def write_json(path: str | Path, payload: dict) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def build_manifest(
    case_id: str,
    docs: Sequence[IngestedDoc],
    *,
    source: str | None = None,
    policy: dict | None = None,
    extra: dict | None = None,
) -> dict:
    entries = [doc.manifest_entry() for doc in docs]
    manifest: dict = {
        "case_id": case_id,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": source,
        "policy": policy or {},
        "documents": entries,
        "totals": {
            "documents": len(entries),
            "chunks": sum(e["chunks"] for e in entries),
            "chars": sum(e["chars"] for e in entries),
            "tokens": sum(e["tokens"] for e in entries),
        },
    }
    if extra:
        for key, value in extra.items():
            manifest[key] = value
    return manifest


# ---------------------------------------------------------------------------
# HTML helpers
# ---------------------------------------------------------------------------


def html_to_text(html: str, selector: str = "#inner") -> str:
    """Extract readable verbatim text from an HTML page.

    Prefers the site's main content container (``#inner`` on titanicinquiry.org),
    keeps inline text intact and turns ``<br>``/block elements into line breaks.
    Navigation, scripts and styles are dropped.
    """
    from bs4 import BeautifulSoup

    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()

    root = soup.select_one(selector) if selector else None
    if root is None:
        root = soup.body or soup

    for br in root.find_all("br"):
        br.replace_with("\n")
    for element in root.find_all(
        ["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "li", "tr", "blockquote", "table"]
    ):
        element.insert_before("\n")
        element.insert_after("\n")

    raw = root.get_text("")
    lines = [re.sub(r"[ \t\u00a0]+", " ", line).strip() for line in raw.splitlines()]
    out: list[str] = []
    for line in lines:
        if line:
            out.append(line)
        elif out and out[-1] != "":
            out.append("")
    while out and out[0] == "":
        out.pop(0)
    while out and out[-1] == "":
        out.pop()
    return "\n".join(out)

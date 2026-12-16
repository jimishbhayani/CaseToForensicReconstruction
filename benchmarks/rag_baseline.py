#!/usr/bin/env python3
"""Chunked-RAG baseline: deterministic BM25 top-k chunks capped at 64K tokens.

For each case this script:

1. parses the blinded corpus with ``engine.verify_citations.parse_corpus`` so a
   "chunk" is exactly one ``=== DOC: <id> | LOC: <loc> ===`` anchored block;
2. scores every chunk against a fixed set of general forensic queries
   (incident timeline, structural damage/failure, positions/headings/sightlines,
   competing witness/telemetry accounts, contradictions, ...) with a
   deterministic BM25 implementation;
3. keeps the union of the per-query top-k chunks, ranked by how many queries
   retrieved them, and packs them - anchors preserved - until the formatted
   corpus reaches ``--max-tokens`` (default 64,000);
4. runs the normal DocketReplay pipeline on that retrieved subset:
   ``engine.compile_scene`` (``--reconcile-locs``), then
   ``engine.verify_citations`` against the **full** blinded corpus, then
   ``engine.snap_score``;
5. saves everything under ``--out-dir`` (default ``/tmp/rag_baseline``) as
   ``<case>.scene.json``, ``<case>.verify.json``, ``<case>.snap.json`` plus a
   ``<case>.retrieval.json`` with the retrieved chunk list and token usage.

Examples
--------
    .venv/bin/python benchmarks/rag_baseline.py --case all --dry-run
    .venv/bin/python benchmarks/rag_baseline.py --case flight1549
    .venv/bin/python benchmarks/rag_baseline.py --case titanic --max-tokens 64000
"""
from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from engine.compile_scene import count_tokens  # noqa: E402
from engine.verify_citations import parse_corpus  # noqa: E402

DEFAULT_ENV_FILE = "/home/ubuntu/.hermes/.env"
DEFAULT_OUT_DIR = "/tmp/rag_baseline"

CASES: dict[str, str] = {
    "flight1549": "data/blinded/flight1549_full.txt",
    "titanic": "data/blinded/titanic.txt",
    "keybridge": "data/blinded/keybridge_full.txt",
}

#: General forensic queries - deliberately case-agnostic.  Each targets one
#: facet a forensic reconstruction has to resolve across documents.
QUERIES: list[dict[str, str]] = [
    {"facet": "timeline", "query": "incident timeline sequence of events time stamp when it happened"},
    {"facet": "structural damage", "query": "structural damage failure fracture hull breach impact collision collapse"},
    {"facet": "positions/headings", "query": "position location coordinates latitude longitude heading course bearing direction speed"},
    {"facet": "sightlines", "query": "sightline line of sight visibility could see distance range bearing"},
    {"facet": "witness accounts", "query": "witness account testimony observation statement said saw heard"},
    {"facet": "telemetry accounts", "query": "telemetry recorded data sensor reading instrument speed altitude track"},
    {"facet": "competing accounts", "query": "competing accounts disagreement conflicting statements different versions discrepancy"},
    {"facet": "contradictions", "query": "contradiction inconsistent conflict between accounts discrepancy distance time"},
    {"facet": "casualties/evacuation", "query": "casualties injuries survivors evacuation rescue lifeboat passengers crew"},
    {"facet": "weather/environment", "query": "weather conditions visibility wind sea state waves darkness night"},
    {"facet": "human response", "query": "crew actions decisions commands warning response emergency procedure"},
    {"facet": "power/systems", "query": "power loss blackout electrical failure engine steering system alarm"},
    {"facet": "official record", "query": "official investigation findings conclusions probable cause report board"},
]

STOPWORDS = frozenset(
    """
    a an and are as at be been being by did do does for from had has have how in
    into is it its of on or that the their there these this to was were what when
    where which who why with would could should about after before during between
    over under than then them they we you i he she his her our your not no all any
    each other such can may might must shall will
    """.split()
)

_WORD_RE = re.compile(r"[a-z0-9]+")


def tokenize(text: str) -> list[str]:
    return [word for word in _WORD_RE.findall(text.lower()) if word not in STOPWORDS]


@dataclass
class Candidate:
    index: int
    doc_id: str
    loc: str
    text: str
    length: int


class BM25:
    """Deterministic BM25 over a fixed list of chunk token lists."""

    def __init__(self, token_lists: list[list[str]], k1: float = 1.5, b: float = 0.75):
        self.k1 = k1
        self.b = b
        self.n = len(token_lists)
        self.lengths = [len(tokens) for tokens in token_lists]
        self.avgdl = (sum(self.lengths) / self.n) if self.n else 0.0
        self.term_freqs: list[dict[str, int]] = []
        df: dict[str, int] = {}
        for tokens in token_lists:
            tf: dict[str, int] = {}
            for token in tokens:
                tf[token] = tf.get(token, 0) + 1
            self.term_freqs.append(tf)
            for token in tf:
                df[token] = df.get(token, 0) + 1
        self.idf = {
            term: math.log(1.0 + (self.n - freq + 0.5) / (freq + 0.5))
            for term, freq in df.items()
        }

    def scores(self, query_tokens: list[str]) -> list[float]:
        terms = [term for term in query_tokens if term in self.idf]
        out = [0.0] * self.n
        if not terms or not self.n:
            return out
        for index in range(self.n):
            tf = self.term_freqs[index]
            length = self.lengths[index]
            norm = self.k1 * (1.0 - self.b + self.b * (length / self.avgdl if self.avgdl else 0.0))
            score = 0.0
            for term in terms:
                freq = tf.get(term, 0)
                if freq:
                    score += self.idf[term] * (freq * (self.k1 + 1.0)) / (freq + norm)
            out[index] = score
        return out


def load_chunks(corpus_path: Path) -> list[Candidate]:
    documents = parse_corpus(corpus_path)
    chunks: list[Candidate] = []
    for doc_id, document in documents.items():
        for chunk in document.chunks:
            chunks.append(
                Candidate(
                    index=len(chunks),
                    doc_id=doc_id,
                    loc=chunk.loc,
                    text=chunk.text,
                    length=len(tokenize(chunk.text)),
                )
            )
    return chunks


def retrieve(
    chunks: list[Candidate],
    *,
    max_tokens: int,
    top_per_query: int = 25,
) -> tuple[str, dict]:
    """Return the formatted ~64K corpus and its retrieval metadata."""
    bm25 = BM25([tokenize(chunk.text) for chunk in chunks])

    hits: dict[int, int] = {}
    best_rank: dict[int, int] = {}
    best_score: dict[int, float] = {}
    matched_facets: dict[int, list[str]] = {}

    for entry in QUERIES:
        scores = bm25.scores(tokenize(entry["query"]))
        ranked = sorted(range(len(chunks)), key=lambda i: (-scores[i], chunks[i].doc_id.casefold(), chunks[i].loc, i))
        taken = 0
        for index in ranked:
            if taken >= top_per_query or scores[index] <= 0.0:
                break
            taken += 1
            hits[index] = hits.get(index, 0) + 1
            rank = taken
            if index not in best_rank or rank < best_rank[index]:
                best_rank[index] = rank
            if index not in best_score or scores[index] > best_score[index]:
                best_score[index] = scores[index]
            matched_facets.setdefault(index, []).append(entry["facet"])

    ordered = sorted(
        hits,
        key=lambda i: (-hits[i], best_rank[i], -best_score[i], chunks[i].doc_id.casefold(), chunks[i].loc, i),
    )

    blocks: list[str] = []
    selected: list[dict] = []
    used = 0
    for index in ordered:
        chunk = chunks[index]
        block = f"=== DOC: {chunk.doc_id} | LOC: {chunk.loc} ===\n{chunk.text}\n\n"
        tokens = count_tokens(block)
        if used + tokens > max_tokens:
            continue
        blocks.append(block)
        used += tokens
        selected.append(
            {
                "doc_id": chunk.doc_id,
                "loc": chunk.loc,
                "tokens": tokens,
                "query_hits": hits[index],
                "best_rank": best_rank[index],
                "best_bm25": round(best_score[index], 6),
                "facets": sorted(set(matched_facets.get(index, []))),
            }
        )

    metadata = {
        "max_tokens": max_tokens,
        "top_per_query": top_per_query,
        "queries": QUERIES,
        "candidate_chunks": len(ordered),
        "retrieved_chunks": len(selected),
        "retrieved_tokens": used,
        "chunks": selected,
    }
    return "".join(blocks), metadata


def run(command: list[str], *, timeout: float | None = None) -> subprocess.CompletedProcess:
    print("$ " + " ".join(command), flush=True)
    return subprocess.run(command, cwd=ROOT, text=True, capture_output=True, timeout=timeout)


def parse_usage(stderr: str) -> dict:
    match = re.search(r"tokens: prompt=(\d+) completion=(\d+) total=(\d+)", stderr)
    if not match:
        return {}
    return {
        "prompt_tokens": int(match.group(1)),
        "completion_tokens": int(match.group(2)),
        "total_tokens": int(match.group(3)),
    }


def summarise(case: str, out_dir: Path) -> dict:
    scene_path = out_dir / f"{case}.scene.json"
    verify_path = out_dir / f"{case}.verify.json"
    snap_path = out_dir / f"{case}.snap.json"
    retrieval_path = out_dir / f"{case}.retrieval.json"

    summary: dict = {"case": case}
    if retrieval_path.exists():
        retrieval = json.loads(retrieval_path.read_text())
        summary["retrieved_chunks"] = retrieval.get("retrieved_chunks")
        summary["retrieved_tokens"] = retrieval.get("retrieved_tokens")
        summary["compile_usage"] = retrieval.get("compile_usage")
    if scene_path.exists():
        scene = json.loads(scene_path.read_text())
        stats = scene.get("stats") or {}
        summary.update(
            {
                "events": stats.get("timeline_event_count"),
                "sightlines": stats.get("sightline_count"),
                "tracks": stats.get("narrative_track_count"),
                "contradictions": stats.get("contradiction_count"),
                "citations": stats.get("citation_count"),
            }
        )
    if verify_path.exists():
        verify = json.loads(verify_path.read_text())
        result = verify.get("summary") or {}
        summary["verified_citations"] = f"{result.get('verified')}/{result.get('total')}"
        summary["verification_rate"] = result.get("verification_rate")
    if snap_path.exists():
        snap = json.loads(snap_path.read_text())
        answers = snap.get("snap") or {}
        summary["snap"] = {
            key: (value.get("noul") if value.get("type") == "noul" else value.get("score"))
            for key, value in answers.items()
            if isinstance(value, dict)
        }
        summary["snap_status"] = snap.get("snap_status")
    return summary


def run_case(args: argparse.Namespace, case: str) -> dict:
    corpus_path = Path(args.corpus) if args.corpus else ROOT / CASES[case]
    if not corpus_path.exists():
        raise SystemExit(f"corpus not found: {corpus_path}")

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    corpus_out = out_dir / f"{case}.corpus.txt"

    print(f"\n=== {case}: {corpus_path} ===", flush=True)
    started = time.time()
    chunks = load_chunks(corpus_path)
    corpus_text, metadata = retrieve(chunks, max_tokens=args.max_tokens, top_per_query=args.top_per_query)
    corpus_out.write_text(corpus_text, encoding="utf-8")
    metadata["case"] = case
    metadata["source_corpus"] = str(corpus_path)
    metadata["corpus_tokens"] = count_tokens(corpus_text)
    metadata["total_chunks_in_corpus"] = len(chunks)
    print(
        f"retrieved {metadata['retrieved_chunks']} / {len(chunks)} chunks, "
        f"{metadata['retrieved_tokens']} tokens -> {corpus_out}",
        flush=True,
    )

    if args.dry_run:
        (out_dir / f"{case}.retrieval.json").write_text(json.dumps(metadata, indent=2) + "\n")
        return metadata

    scene_out = out_dir / f"{case}.scene.json"
    verify_out = out_dir / f"{case}.verify.json"
    snap_out = out_dir / f"{case}.snap.json"

    compile_cmd = [
        sys.executable, "-m", "engine.compile_scene", str(corpus_out),
        "--case-id", f"{case}_rag64k",
        "--out", str(scene_out),
        "--env-file", args.env_file,
        "--reconcile-locs",
    ]
    compile_started = time.time()
    compiled = run(compile_cmd)
    if compiled.stdout:
        print(compiled.stdout, end="")
    if compiled.stderr:
        print(compiled.stderr, end="")
    metadata["compile_usage"] = parse_usage(compiled.stderr)
    metadata["compile_elapsed_s"] = round(time.time() - compile_started, 1)
    (out_dir / f"{case}.retrieval.json").write_text(json.dumps(metadata, indent=2) + "\n")
    if compiled.returncode != 0:
        raise SystemExit(f"compile_scene failed for {case} (exit {compiled.returncode})")

    verify_cmd = [
        sys.executable, "engine/verify_citations.py", str(scene_out),
        "--corpus", str(corpus_path),
        "--json-out", str(verify_out),
    ]
    verified = run(verify_cmd)
    if verified.stdout:
        print(verified.stdout, end="")
    if verified.stderr:
        print(verified.stderr, end="")
    if verified.returncode != 0:
        raise SystemExit(f"verify_citations failed for {case} (exit {verified.returncode})")

    snap_cmd = [
        sys.executable, "-m", "engine.snap_score", str(scene_out),
        "--verify", str(verify_out),
        "--out", str(snap_out),
        "--env-file", args.env_file,
    ]
    snapped = run(snap_cmd)
    if snapped.stdout:
        print(snapped.stdout, end="")
    if snapped.stderr:
        print(snapped.stderr, end="")

    metadata["elapsed_s"] = round(time.time() - started, 1)
    (out_dir / f"{case}.retrieval.json").write_text(json.dumps(metadata, indent=2) + "\n")
    return summarise(case, out_dir)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--case", choices=[*CASES, "all"], default="all")
    parser.add_argument("--corpus", default=None, help="override the blinded corpus path")
    parser.add_argument("--max-tokens", type=int, default=64000, help="retrieved chunk budget (default 64000)")
    parser.add_argument("--top-per-query", type=int, default=25, help="chunks kept per forensic query (default 25)")
    parser.add_argument("--out-dir", default=DEFAULT_OUT_DIR, help=f"output directory (default {DEFAULT_OUT_DIR})")
    parser.add_argument("--env-file", default=DEFAULT_ENV_FILE, help=f"API key env file (default {DEFAULT_ENV_FILE})")
    parser.add_argument("--dry-run", action="store_true", help="build the retrieved corpus but do not call the API")
    args = parser.parse_args(argv)

    if args.case == "all" and args.corpus:
        parser.error("--corpus can only be used with a single --case")

    cases = list(CASES) if args.case == "all" else [args.case]
    summaries = []
    for case in cases:
        summaries.append(run_case(args, case))

    print("\n=== summary ===")
    print(json.dumps(summaries, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

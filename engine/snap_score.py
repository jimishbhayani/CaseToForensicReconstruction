"""Optional SNAP quality scoring for a compiled SceneGraph.

SubQ Snap 1.3 is a judge, not part of the reconstruction.  It is asked a fixed
set of questions about one ``state`` document (a JSON/text summary of the
SceneGraph plus the deterministic citation-verification metrics) through
``POST /v1/systemone``:

    {
      "model": "subq-snap-1.3",
      "state": "<summary of the SceneGraph + verify metrics>",
      "questions": {
        "citations_grounded": {"type": "noul", ...},
        "competing_accounts_separated": {"type": "noul", ...},
        "reconstruction_quality": {"type": "score", ...}
      }
    }

The deterministic metrics printed alongside the score come from the scene and
from ``engine/verify_citations.py``; Snap never supplies them.  When the
endpoint is not available the command still records the local metrics and
falls back gracefully.

    .venv/bin/python -m engine.snap_score examples/flight1549.scene.json
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import requests

from .compile_scene import DEFAULT_BASE_URL, DEFAULT_ENV_FILE, load_api_key
from .schema import SceneGraph

DEFAULT_MODEL = "subq-snap-1.3"
DEFAULT_SYSTEMONE_PATH = "/systemone"

#: The Snap 1.3 question set.  ``noul`` questions answer true/false against the
#: supplied criteria; ``score`` questions pick one label from ``criteria``.
QUESTIONS: dict[str, dict] = {
    "citations_grounded": {
        "type": "noul",
        "instructions": (
            "Considering both the scene citations AND the deterministic verification summary, "
            "are claims well-grounded with verified verbatim doc_id/loc citations?"
        ),
        "criteria": {
            "true": "High deterministic verification_rate (>=0.70) with verbatim quotes anchored to real doc_id/loc pairs",
            "false": "Low deterministic verification_rate, frequent not_found/doc_mismatch citations, or uncited claims",
        },
    },
    "competing_accounts_separated": {
        "type": "noul",
        "instructions": (
            "Are incompatible witness, telemetry, and official accounts preserved as distinct narrative tracks "
            "with quantified, cross-cited contradictions rather than merged?"
        ),
        "criteria": {
            "true": "Multiple distinct account_types preserved as separate tracks and disagreements quantified in contradictions",
            "false": "Single merged account, missing official/telemetry contrast, or unquantified contradictions",
        },
    },
    "spatial_temporal_rigor": {
        "type": "score",
        "instructions": (
            "Rate kinematic and spatial-temporal consistency: do positions, speeds, headings, "
            "timestamps, and sightlines agree quantitatively rather than being purely schematic?"
        ),
        "criteria": ["Inconsistent", "Schematic", "Coherent", "Rigorous"],
    },
    "reconstruction_quality": {
        "type": "score",
        "instructions": (
            "Rate the overall forensic reconstruction completeness, citation audit rate, "
            "and spatial-temporal coherence."
        ),
        "criteria": ["Incomplete", "Basic", "Solid", "Courtroom-grade"],
    },
}


# ---------------------------------------------------------------------------
# Deterministic inputs: local metrics and citation verification
# ---------------------------------------------------------------------------


def local_metrics(scene: SceneGraph) -> dict:
    citations = list(scene.iter_citations())
    return {
        "case_id": scene.case_meta.case_id,
        "title": scene.case_meta.title,
        "source_tokens": scene.stats.source_tokens,
        "entities": len(scene.entities),
        "events": len(scene.timeline_events),
        "sightlines": sum(len(event.sightlines) for event in scene.timeline_events),
        "tracks": len(scene.narrative_tracks),
        "contradictions": len(scene.contradictions),
        "citations": len(citations),
        "cited_documents": sorted({citation.doc_id for citation in citations}),
        "witness_tracks": sum(1 for track in scene.narrative_tracks if track.account_type.value == "witness"),
        "telemetry_tracks": sum(1 for track in scene.narrative_tracks if track.account_type.value == "telemetry"),
        "official_tracks": sum(1 for track in scene.narrative_tracks if track.account_type.value == "official"),
        "reconstructed_tracks": sum(
            1 for track in scene.narrative_tracks if track.account_type.value == "reconstructed"
        ),
    }


def _verify_candidates(scene_path: Path, scene: SceneGraph) -> list[Path]:
    name = scene_path.name
    stem = name[: -len(".scene.json")] if name.endswith(".scene.json") else scene_path.stem
    case_id = scene.case_meta.case_id
    return [
        scene_path.with_name(f"{stem}.verify.json"),
        Path("examples") / f"{case_id}.verify.json",
        Path("examples") / f"{stem}.verify.json",
    ]


def resolve_verify_summary(scene_path: Path, scene: SceneGraph, explicit: str | None = None) -> dict | None:
    """Load an existing verify.json summary (or compute one from --corpus)."""
    if explicit:
        candidates = [Path(explicit)]
    else:
        candidates = _verify_candidates(scene_path, scene)
    for candidate in candidates:
        if candidate.exists():
            try:
                payload = json.loads(candidate.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if isinstance(payload, dict):
                summary = payload.get("summary")
                if isinstance(summary, dict):
                    return summary
                return payload
    return None


def compute_verify_summary(scene: SceneGraph, corpus_path: str | Path) -> dict:
    """Run the deterministic verifier in-process over a corpus."""
    from .verify_citations import parse_corpus, summarise, verify_citation, walk_citations

    documents = parse_corpus(Path(corpus_path))
    citations = walk_citations(scene.model_dump(mode="json"))
    results = [verify_citation(path, citation, documents) for path, citation in citations]
    return summarise(results)


def extract_cited_corpus_excerpts(
    scene: SceneGraph,
    corpus_path: str | Path,
    *,
    max_chars: int = 12000,
    max_chunks: int = 10,
) -> str:
    """Pull targeted anchored chunks actually cited by the scene for spot-checking."""
    from .verify_citations import find_document, parse_corpus, parse_loc

    documents = parse_corpus(Path(corpus_path))
    selected: list[str] = []
    seen_keys: set[tuple[str, str]] = set()
    used_chars = 0

    for citation in scene.iter_citations():
        if len(selected) >= max_chunks or used_chars >= max_chars:
            break
        doc = find_document(documents, citation.doc_id)
        if doc is None or not doc.chunks:
            continue
        cited_loc = parse_loc(citation.loc)
        chosen = None
        for chunk in doc.chunks:
            if cited_loc.overlaps(parse_loc(chunk.loc)) is True or chunk.loc.casefold() == citation.loc.casefold():
                chosen = chunk
                break
        if chosen is None:
            chosen = doc.chunks[0]
        key = (doc.doc_id, chosen.loc)
        if key in seen_keys:
            continue
        seen_keys.add(key)
        header = f"=== DOC: {doc.doc_id} | LOC: {chosen.loc} ===\n"
        remaining = max_chars - used_chars - len(header)
        if remaining <= 100:
            break
        snippet = chosen.text[: min(remaining, 1400)]
        block = header + snippet
        selected.append(block)
        used_chars += len(block) + 2

    return "\n\n".join(selected)


# ---------------------------------------------------------------------------
# Request
# ---------------------------------------------------------------------------


def build_state(
    scene: SceneGraph,
    metrics: dict,
    verify_summary: dict | None,
    corpus_excerpt: str | None = None,
) -> str:
    """The single ``state`` document: SceneGraph summary plus verify metrics."""
    state: dict = {
        "case_meta": scene.case_meta.model_dump(mode="json"),
        "map_bounds": scene.map_bounds.model_dump(mode="json"),
        "local_metrics": metrics,
        "verification": verify_summary,
        "scene": scene.model_dump(mode="json"),
    }
    if corpus_excerpt:
        state["corpus_excerpt_for_citation_spot_check"] = corpus_excerpt
    return json.dumps(state, ensure_ascii=False, indent=2)


def build_payload(
    scene: SceneGraph,
    model: str,
    metrics: dict,
    verify_summary: dict | None,
    corpus_excerpt: str | None = None,
) -> dict:
    return {
        "model": model,
        "state": build_state(scene, metrics, verify_summary, corpus_excerpt),
        "questions": QUESTIONS,
    }


def parse_score(payload: object) -> dict:
    """Pull the per-question answers out of a Snap 1.3 reply.

    The endpoint may wrap the answers (``answers``/``results``/``output`` ...),
    so unwrap the first dict we find and otherwise return the payload as-is.
    """
    if not isinstance(payload, dict):
        return {"raw": payload}
    for key in ("answers", "results", "scores", "output", "result", "score", "data"):
        value = payload.get(key)
        if isinstance(value, dict):
            return value
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
            except json.JSONDecodeError:
                continue
            if isinstance(parsed, dict):
                return parsed
    return payload


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scene", help="validated .scene.json")
    parser.add_argument("--corpus", default=None, help="optional blinded corpus for a citation spot-check excerpt")
    parser.add_argument("--verify", default=None, help="verify.json to read metrics from (default: examples/<case>.verify.json)")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL)
    parser.add_argument("--systemone-path", default=DEFAULT_SYSTEMONE_PATH)
    parser.add_argument("--api-key-env", default="SUBQ_API_KEY")
    parser.add_argument("--env-file", default=DEFAULT_ENV_FILE)
    parser.add_argument("--out", default=None, help="where to save the score (default examples/<case>.snap.json)")
    parser.add_argument("--timeout", type=float, default=300.0)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    scene_path = Path(args.scene)
    if not scene_path.exists():
        parser.error(f"scene not found: {scene_path}")
    scene = SceneGraph.model_validate_json(scene_path.read_text(encoding="utf-8"))

    metrics = local_metrics(scene)
    print("local metrics: " + json.dumps(metrics, ensure_ascii=False))

    verify_summary = None
    if args.corpus:
        verify_summary = compute_verify_summary(scene, args.corpus)
    else:
        verify_summary = resolve_verify_summary(scene_path, scene, args.verify)
    print("verification: " + json.dumps(verify_summary, ensure_ascii=False))

    excerpt = None
    if args.corpus:
        excerpt = extract_cited_corpus_excerpts(scene, args.corpus)

    payload = build_payload(scene, args.model, metrics, verify_summary, excerpt)
    url = args.base_url.rstrip("/") + "/" + args.systemone_path.lstrip("/")
    state_chars = len(payload["state"])
    print(f"systemone: POST {url} (model={args.model}, {state_chars} state chars, {len(QUESTIONS)} questions)")

    if args.dry_run:
        print(
            json.dumps(
                {
                    "url": url,
                    "model": args.model,
                    "state_chars": state_chars,
                    "questions": list(QUESTIONS),
                    "verification": verify_summary,
                },
                indent=2,
            )
        )
        return 0

    out_path = Path(args.out or Path("examples") / f"{scene.case_meta.case_id}.snap.json")
    record: dict = {
        "case_id": scene.case_meta.case_id,
        "model": args.model,
        "systemone_url": url,
        "metrics": metrics,
        "verification": verify_summary,
        "snap": None,
        "snap_status": "not_requested",
    }

    def save() -> None:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            json.dumps(record, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        print(f"saved: {out_path}")

    api_key = load_api_key(args.api_key_env, args.env_file)
    if not api_key:
        print(f"ERROR: {args.api_key_env} not found in the environment or {args.env_file}", file=sys.stderr)
        record["snap_status"] = "auth_missing"
        save()
        return 2

    try:
        response = requests.post(
            url,
            json=payload,
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            timeout=args.timeout,
        )
    except requests.RequestException as exc:
        print(f"SNAP scoring unavailable (network): {exc}")
        record["snap_status"] = "unavailable"
        record["detail"] = str(exc)
        save()
        return 0

    if response.status_code in (404, 400):
        print(f"SNAP scoring unavailable ({response.status_code}): {response.text[:400]}")
        record["snap_status"] = "unavailable"
        record["detail"] = response.text[:400]
        save()
        return 0
    if response.status_code in (401, 403):
        print(f"ERROR: SNAP authentication failed ({response.status_code}): {response.text[:300]}", file=sys.stderr)
        record["snap_status"] = "auth_failed"
        record["detail"] = response.text[:300]
        save()
        return 2
    if response.status_code >= 400:
        print(f"ERROR: SNAP request failed ({response.status_code}): {response.text[:400]}", file=sys.stderr)
        record["snap_status"] = "error"
        record["detail"] = response.text[:400]
        save()
        return 1

    try:
        body = response.json()
    except ValueError:
        print("ERROR: SNAP returned non-JSON:", response.text[:400], file=sys.stderr)
        record["snap_status"] = "error"
        record["detail"] = "non-JSON response: " + response.text[:400]
        save()
        return 1

    result = parse_score(body)
    print(json.dumps(result, indent=2, ensure_ascii=False))

    record["snap"] = result
    record["snap_status"] = "ok"
    record["raw_response"] = body
    save()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

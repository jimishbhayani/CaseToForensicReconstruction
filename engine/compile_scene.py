"""Compile a blinded case text into a validated SceneGraph with SubQ Savant.

One request, one pass: the complete corpus is sent in a single chat completion
(no chunking, no retrieval), the reply is parsed as JSON, and the result is
validated against :class:`engine.schema.SceneGraph` before being written to
``examples/<case>.scene.json``.

Examples
--------
    .venv/bin/python -m engine.compile_scene data/blinded/flight1549.txt
    .venv/bin/python -m engine.compile_scene data/blinded/keybridge.txt --dry-run
    .venv/bin/python -m engine.compile_scene data/blinded/flight1549.txt \\
        --from-raw examples/flight1549.scene.raw.json --out examples/flight1549.scene.json
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
from pathlib import Path

from .schema import SceneGraph, scene_graph_json_schema

DEFAULT_BASE_URL = "https://api.subq.ai/v1"
DEFAULT_MODEL = "subq-savant-latest"
DEFAULT_ENV_FILE = ".env"
DEFAULT_REASONING_EFFORT = "high"


def count_tokens(text: str) -> int:
    """Token count with the same encoding the ingest pipeline uses."""
    import tiktoken

    return len(tiktoken.get_encoding("cl100k_base").encode(text))


# ---------------------------------------------------------------------------
# Configuration helpers
# ---------------------------------------------------------------------------


def load_api_key(env_var: str = "SUBQ_API_KEY", env_file: str | None = DEFAULT_ENV_FILE) -> str | None:
    key = os.environ.get(env_var)
    if key and key.strip():
        return key.strip()
    if env_file:
        path = Path(env_file)
        if path.exists():
            for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                if line.startswith("export "):
                    line = line[len("export "):].strip()
                if "=" not in line:
                    continue
                name, value = line.split("=", 1)
                if name.strip() == env_var:
                    return value.strip().strip('"').strip("'")
    return None


def extract_json(text: str) -> dict:
    """Parse a JSON object out of a model reply (tolerates code fences/prose)."""
    text = (text or "").strip()
    if not text:
        raise ValueError("empty model response")
    fenced = re.match(r"^```[A-Za-z0-9_-]*\s*(.*?)\s*```$", text, re.DOTALL)
    if fenced:
        text = fenced.group(1).strip()
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        if start < 0:
            raise ValueError("no JSON object found in model response")
        value, _ = json.JSONDecoder().raw_decode(text[start:])
    if not isinstance(value, dict):
        raise ValueError("model response is not a JSON object")
    return value


# ---------------------------------------------------------------------------
# Payload normalisation
# ---------------------------------------------------------------------------


def _finite_number(value: object) -> float | None:
    """Return ``value`` as a finite float, or None when it is not numeric."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    return number if math.isfinite(number) else None


def _payload_positions(payload: dict):
    """Yield every (x, y) pair that the schema checks against map_bounds."""

    def point(x: object, y: object) -> tuple[float, float] | None:
        px, py = _finite_number(x), _finite_number(y)
        if px is None or py is None:
            return None
        return px, py

    for landmark in payload.get("landmarks") or []:
        if isinstance(landmark, dict):
            found = point(landmark.get("x"), landmark.get("y"))
            if found:
                yield found
    for entity in payload.get("entities") or []:
        if isinstance(entity, dict):
            found = point(entity.get("initial_x"), entity.get("initial_y"))
            if found:
                yield found
    for event in payload.get("timeline_events") or []:
        if not isinstance(event, dict):
            continue
        found = point(event.get("x"), event.get("y"))
        if found:
            yield found
        for sightline in event.get("sightlines") or []:
            if isinstance(sightline, dict):
                found = point(sightline.get("target_x"), sightline.get("target_y"))
                if found:
                    yield found
    for track in payload.get("narrative_tracks") or []:
        if not isinstance(track, dict):
            continue
        for waypoint in track.get("waypoints") or []:
            if isinstance(waypoint, dict):
                found = point(waypoint.get("x"), waypoint.get("y"))
                if found:
                    yield found


def fit_map_bounds(payload: dict) -> dict:
    """Expand ``map_bounds`` so every positioned object lies inside it.

    Scans landmarks, entity initial positions, timeline events (including
    sightline target points) and narrative-track waypoints.  When a point falls
    outside the declared bounds the extent grows to include the full data range
    plus 5% padding; existing bounds are never shrunk.  Returns the same payload
    for convenient chaining before ``SceneGraph.model_validate``.
    """
    positions = list(_payload_positions(payload))
    if not positions:
        return payload

    bounds = payload.get("map_bounds")
    if isinstance(bounds, dict):
        current = {key: _finite_number(bounds.get(key)) for key in ("min_x", "max_x", "min_y", "max_y")}
        if all(value is not None for value in current.values()) and all(
            current["min_x"] <= x <= current["max_x"] and current["min_y"] <= y <= current["max_y"]
            for x, y in positions
        ):
            # Every positioned object already fits: never touch a valid scene.
            return payload

    xs = [x for x, _ in positions]
    ys = [y for _, y in positions]
    data_min_x, data_max_x = min(xs), max(xs)
    data_min_y, data_max_y = min(ys), max(ys)
    span_x = data_max_x - data_min_x
    span_y = data_max_y - data_min_y

    def padding(span: float, fallback: float) -> float:
        if span > 0:
            return 0.05 * span
        if fallback > 0:
            return 0.05 * fallback
        return 1.0

    pad_x = padding(span_x, span_y)
    pad_y = padding(span_y, span_x)
    wanted = {
        "min_x": data_min_x - pad_x,
        "max_x": data_max_x + pad_x,
        "min_y": data_min_y - pad_y,
        "max_y": data_max_y + pad_y,
    }

    bounds = payload.get("map_bounds")
    if not isinstance(bounds, dict):
        bounds = {}
        payload["map_bounds"] = bounds
    for key, target in wanted.items():
        current = _finite_number(bounds.get(key))
        if current is None or (key.startswith("min") and target < current) or (
            key.startswith("max") and target > current
        ):
            bounds[key] = target
    return payload


def strip_stray_keys(payload: dict) -> dict:
    """Drop known stray null/empty keys emitted on large single-pass prompts.

    These fields are not part of the strict schema, so leaving them in would
    fail ``SceneGraph`` validation with ``extra_forbidden`` even though the
    surrounding object is otherwise valid.
    """
    case_meta = payload.get("case_meta")
    if isinstance(case_meta, dict):
        case_meta.pop("case_title", None)
    for contradiction in payload.get("contradictions") or []:
        if isinstance(contradiction, dict):
            contradiction.pop("content_placeholder", None)
    return payload


def normalize_sightlines(payload: dict) -> dict:
    """Keep exactly one sightline target when a model emits both entity/landmark and x/y."""
    for event in payload.get("timeline_events") or []:
        if not isinstance(event, dict):
            continue
        for sl in event.get("sightlines") or []:
            if not isinstance(sl, dict):
                continue
            if sl.get("target_entity_id") is not None:
                sl["target_landmark_id"] = None
                sl["target_x"] = None
                sl["target_y"] = None
            elif sl.get("target_landmark_id") is not None:
                sl["target_x"] = None
                sl["target_y"] = None
    return payload


def normalize_forensic_replay(payload: dict) -> dict:
    """Normalise minor forensic_replay slips before strict schema validation.

    Fixes reversed fraction ranges, deduplicates compartment ids, drops unknown
    flooded_compartments ids, and clears invalid keyframe event_id pointers so
    an expensive single-pass compile is not discarded over a minor reference slip.
    """
    replay = payload.get("forensic_replay")
    if not isinstance(replay, dict):
        return payload

    profile = replay.get("profile")
    if not isinstance(profile, dict):
        return payload

    valid_comp_ids: set[str] = set()
    cleaned_compartments: list[dict] = []
    for comp in profile.get("compartments") or []:
        if not isinstance(comp, dict):
            continue
        cid = comp.get("id")
        if not isinstance(cid, str) or not cid or cid in valid_comp_ids:
            continue
        start = _finite_number(comp.get("x_start_frac"))
        end = _finite_number(comp.get("x_end_frac"))
        if start is not None and end is not None:
            if start > end:
                comp["x_start_frac"], comp["x_end_frac"] = end, start
            elif start == end:
                comp["x_end_frac"] = min(1.0, start + 0.01)
                if comp["x_end_frac"] <= start:
                    comp["x_start_frac"] = max(0.0, end - 0.01)
        valid_comp_ids.add(cid)
        cleaned_compartments.append(comp)
    profile["compartments"] = cleaned_compartments

    valid_event_ids = {
        ev.get("id")
        for ev in (payload.get("timeline_events") or [])
        if isinstance(ev, dict) and isinstance(ev.get("id"), str)
    }

    keyframes = [kf for kf in (replay.get("keyframes") or []) if isinstance(kf, dict)]
    for kf in keyframes:
        event_id = kf.get("event_id")
        if event_id is not None and event_id not in valid_event_ids:
            kf["event_id"] = None
        b_start = _finite_number(kf.get("breach_start_frac"))
        b_end = _finite_number(kf.get("breach_end_frac"))
        if b_start is not None and b_end is not None and b_start > b_end:
            kf["breach_start_frac"], kf["breach_end_frac"] = b_end, b_start
        flooded = kf.get("flooded_compartments")
        if isinstance(flooded, list):
            seen_flooded: set[str] = set()
            cleaned_flooded: list[str] = []
            for cid in flooded:
                if isinstance(cid, str) and cid in valid_comp_ids and cid not in seen_flooded:
                    seen_flooded.add(cid)
                    cleaned_flooded.append(cid)
            kf["flooded_compartments"] = cleaned_flooded

    if keyframes and all(_finite_number(kf.get("time_seconds")) is not None for kf in keyframes):
        keyframes.sort(key=lambda kf: float(kf["time_seconds"]))
    replay["keyframes"] = keyframes

    return payload


def normalize_payload(payload: dict) -> dict:
    """Apply every deterministic normalisation before strict schema validation."""
    payload = strip_stray_keys(payload)
    payload = normalize_sightlines(payload)
    payload = normalize_forensic_replay(payload)
    payload = fit_map_bounds(payload)
    return payload


def reconcile_citation_locs(payload: dict, corpus_path: Path) -> int:
    """Deterministically snap unambiguous chunk-loc mismatches against the corpus.

    When a citation's verbatim_quote occurs (exact or normalised) inside the
    already-cited doc_id at exactly one chunk location and the cited loc does
    not overlap it, update ``loc`` to that verified chunk anchor. Never alters
    quotes or doc_ids. Returns the number of reconciled locations.
    """
    from .verify_citations import parse_corpus, verify_citation, walk_citations

    documents = parse_corpus(corpus_path)
    reconciled = 0
    for path, citation in walk_citations(payload):
        res = verify_citation(path, citation, documents)
        if res.status == "loc_mismatch" and res.doc_ok and len(res.found_locs) == 1:
            citation["loc"] = res.found_locs[0]
            reconciled += 1
    return reconciled


# ---------------------------------------------------------------------------
# Prompt
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """\
You are a forensic reconstruction analyst. You receive the complete, blinded \
record of one accident and must reconstruct the scene as a single SceneGraph \
JSON object.

Ground rules:
1. Use ONLY the supplied corpus. Do not use outside knowledge about the case, \
even if you recognise it.
2. Every factual claim must carry at least one Citation. doc_id and loc must \
be copied from the nearest preceding corpus anchor (=== DOC: <id> | LOC: <loc> ===) \
and verbatim_quote must be an EXACT substring of the text under that anchor. \
Never paraphrase inside verbatim_quote. Short quotes are fine; keep them long \
enough to be unambiguous.
3. Citations must point at the evidence that actually supports the claim. If a \
witness says one thing and telemetry another, cite each separately.
4. Positions are meters in a local planar frame. Choose an origin, say what it \
is in map_bounds.origin_description, and set map_bounds so EVERY landmark, \
entity initial position, event and track waypoint lies inside it.
5. heading_deg is compass degrees (0 = north, clockwise). tilt_deg is pitch in \
degrees (+ up, - down). Both are bounded by the schema.
6. Represent competing versions of events as separate narrative_tracks \
(witness vs telemetry vs official vs reconstructed), each with its own \
waypoints and evidence. Do not merge incompatible accounts.
7. Record explicit disagreements between accounts in contradictions, naming \
the competing track ids and, when possible, the time/distance discrepancy.
8. Prefer concrete, reconstructable values. If a value is genuinely unknown, \
leave an optional field null rather than inventing it.
9. Output exactly one JSON object that validates against the schema below. \
No markdown, no commentary.
10. Populate forensic_replay whenever the incident centres on a ship, aircraft \
or bridge_channel (vessel striking a bridge/pier). For other incident domains \
(such as rail derailments, road collisions, industrial/structural accidents) \
where none of those three cutaway templates fits, set forensic_replay to null \
so the tactical map reconstruction stands on its own. When populated, its \
profile must describe the real structure: kind (ship, aircraft or \
bridge_channel), length_m, beam_or_span_m, height_m, funnel_or_engine_count, \
hazard_label (a short uppercase label for the specific hazard or target, e.g. \
'ICEBERG', 'BIRD FLOCK', 'PIER 17', 'SHOAL', 'TERRAIN'), and compartments laid \
out bow-to-stern (or nose-to-tail) with x_start_frac < x_end_frac running from \
0 at the bow/nose to 1 at the stern/tail, each with a unique id, name and label. \
close_bounds_m is the half-extent of the close-up frame in meters.
11. When forensic_replay is populated, provide 12-18 ForensicKeyframe steps in \
chronological order that show the physical progression, not just labels: \
approach, impact or breach, compartment flooding, pitch/roll/altitude changes, \
lights out, and the final hull state. Use close_x_m and close_y_m for local \
meters around the structure or impact point, hazard_x_m and hazard_y_m for the \
hazard or target, hazard_label when overriding the profile hazard label, \
breach_start_frac and breach_end_frac for the damaged hull section, \
flooded_compartments using ONLY ids defined in profile.compartments, \
flood_level_frac, funnels_standing, lifeboats_launched, break_frac and \
stern_angle_deg when the hull breaks, and bridge_span_collapsed for a bridge \
strike. hull_state is one of intact, splitting, broken, collapsed or ditched. \
pitch_deg is positive when the bow or nose points UP and negative when it \
points DOWN; roll_deg is positive to starboard and negative to port. When a \
competing account says the structure stayed intact, record it on the same \
keyframe with alt_track_hull_state and alt_track_label rather than hiding it. \
Every keyframe must carry evidence with verbatim citations supporting its \
numbers and state changes.
12. forensic_replay coordinates are a separate close-up frame bounded by \
close_bounds_m; they are not map_bounds coordinates and must not be mixed with \
landmark, event or track positions. Keep keyframe displacement (close_x_m, \
close_y_m) consistent with heading_deg (0 = +y north, 90 = +x east, 270 = -x \
west), and for lateral/grazing contacts place hazard_x_m / hazard_y_m outside \
the hull half-beam (beam_or_span_m / 2) on the struck side rather than overlapping \
the structure centerline.
13. Weight evidence by causal and forensic relevance rather than document length: \
prioritize recorded physical telemetry (FDR/VDR/radar), damage and inspection \
findings, and eyewitness observations near the critical causal sequence ahead \
of repetitive routine or no-fault procedural testimony, while keeping genuine \
disagreements in contradictions.

The schema (Pydantic v2 JSON schema) is:

{schema}
"""


def build_messages(
    corpus: str,
    case_id: str,
    corpus_path: str,
    max_chars: int | None = None,
    prompt_extra: str | None = None,
) -> list[dict]:
    schema = json.dumps(scene_graph_json_schema(), ensure_ascii=False)
    system = SYSTEM_PROMPT.format(schema=schema)
    body = corpus
    if max_chars is not None and len(body) > max_chars:
        raise ValueError(f"corpus is {len(body)} chars, above the --max-input-chars limit {max_chars}")
    extra_block = f"\nAdditional reconstruction guidance:\n{prompt_extra.strip()}\n" if prompt_extra else ""
    user = (
        f"case_id: {case_id}\n"
        f"source_corpus: {corpus_path}\n"
        f"{extra_block}\n"
        "BLINDED CASE CORPUS\n"
        "===================\n\n"
        f"{body}\n\n"
        "===================\n"
        "Produce the SceneGraph JSON object now."
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]


# ---------------------------------------------------------------------------
# API call
# ---------------------------------------------------------------------------


def call_savant(
    messages: list[dict],
    *,
    api_key: str,
    base_url: str,
    model: str,
    reasoning_effort: str | None,
    json_mode: bool,
    max_output_tokens: int | None,
    timeout: float,
    stream: bool = True,
) -> object:
    from types import SimpleNamespace
    from openai import BadRequestError, OpenAI

    client = OpenAI(api_key=api_key, base_url=base_url, timeout=timeout)
    kwargs: dict = {
        "model": model,
        "messages": messages,
    }
    if reasoning_effort and reasoning_effort != "default":
        kwargs["reasoning_effort"] = reasoning_effort
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}
    if max_output_tokens:
        kwargs["max_tokens"] = max_output_tokens
    if stream:
        kwargs["stream"] = True
        kwargs["stream_options"] = {"include_usage": True}

    def _invoke(kw: dict) -> object:
        try:
            resp = client.chat.completions.create(**kw)
        except TypeError as exc:
            if "reasoning_effort" in str(exc) and "reasoning_effort" in kw:
                kw = dict(kw)
                effort = kw.pop("reasoning_effort")
                kw["extra_body"] = {"reasoning_effort": effort}
                resp = client.chat.completions.create(**kw)
            else:
                raise
        except BadRequestError:
            if "stream_options" in kw:
                kw = dict(kw)
                kw.pop("stream_options", None)
                return _invoke(kw)
            if "response_format" in kw:
                kw = dict(kw)
                kw.pop("response_format", None)
                return _invoke(kw)
            raise

        if not kw.get("stream"):
            return resp

        content_parts: list[str] = []
        finish_reason = None
        usage_obj = None
        for chunk in resp:
            if getattr(chunk, "usage", None):
                usage_obj = chunk.usage
            choices = getattr(chunk, "choices", None) or []
            if not choices:
                continue
            c0 = choices[0]
            if getattr(c0, "finish_reason", None):
                finish_reason = c0.finish_reason
            delta = getattr(c0, "delta", None)
            if delta is not None and getattr(delta, "content", None):
                content_parts.append(delta.content)
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="".join(content_parts)), finish_reason=finish_reason)],
            usage=usage_obj,
        )

    return _invoke(kwargs)


def response_text(response: object) -> str:
    choices = getattr(response, "choices", None) or []
    if not choices:
        raise ValueError("model response has no choices")
    content = getattr(choices[0].message, "content", None)
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict):
                parts.append(item.get("text", ""))
            else:
                parts.append(getattr(item, "text", str(item)))
        content = "".join(parts)
    if not content:
        finish = getattr(choices[0], "finish_reason", None)
        raise ValueError(f"model response has empty content (finish_reason={finish!r})")
    return str(content)


def usage_line(response: object) -> str:
    usage = getattr(response, "usage", None)
    if not usage:
        return ""
    prompt = getattr(usage, "prompt_tokens", None)
    completion = getattr(usage, "completion_tokens", None)
    total = getattr(usage, "total_tokens", None)
    return f"tokens: prompt={prompt} completion={completion} total={total}"


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("corpus", help="blinded case text (anchored corpus)")
    parser.add_argument("--out", default=None, help="scene JSON output (default examples/<case>.scene.json)")
    parser.add_argument("--from-raw", default=None, metavar="RAW_JSON",
                        help="normalise and validate an existing .raw.json payload instead of calling the API")
    parser.add_argument("--case-id", default=None, help="case id (default: corpus file stem)")
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL)
    parser.add_argument("--reasoning-effort", default=DEFAULT_REASONING_EFFORT,
                        choices=["default", "low", "medium", "high"])
    parser.add_argument("--api-key-env", default="SUBQ_API_KEY")
    parser.add_argument("--env-file", default=DEFAULT_ENV_FILE)
    parser.add_argument("--json-mode", action="store_true", default=True,
                        help="ask for a JSON object (default on)")
    parser.add_argument("--no-json-mode", dest="json_mode", action="store_false")
    parser.add_argument("--max-output-tokens", type=int, default=None)
    parser.add_argument("--max-input-tokens", type=int, default=None,
                        help="refuse to send more than this many prompt tokens")
    parser.add_argument("--max-input-chars", type=int, default=None)
    parser.add_argument("--prompt-extra", default=None, help="optional extra reconstruction guidance appended to the prompt")
    parser.add_argument("--no-stream", dest="stream", action="store_false", default=True,
                        help="disable streaming (streaming keeps long requests alive)")
    parser.add_argument("--timeout", type=float, default=1800.0, help="request timeout in seconds")
    parser.add_argument("--repair-attempts", type=int, default=1,
                        help="compact schema-repair turns if initial JSON fails Pydantic validation (default 1)")
    parser.add_argument("--reconcile-locs", action="store_true", default=True,
                        help="deterministically snap unambiguous loc_mismatch anchors against the corpus (default on)")
    parser.add_argument("--no-reconcile-locs", dest="reconcile_locs", action="store_false")
    parser.add_argument("--dry-run", action="store_true", help="build and print the request without calling the API")
    args = parser.parse_args(argv)

    corpus_path = Path(args.corpus)
    if not corpus_path.exists():
        parser.error(f"corpus not found: {corpus_path}")
    corpus = corpus_path.read_text(encoding="utf-8", errors="replace")
    case_id = args.case_id or corpus_path.stem
    out_path = Path(args.out or Path("examples") / f"{case_id}.scene.json")

    input_tokens = count_tokens(corpus)
    print(f"corpus: {corpus_path} ({len(corpus)} chars, ~{input_tokens} content tokens)", file=sys.stderr)

    if args.from_raw:
        raw_path = Path(args.from_raw)
        if not raw_path.exists():
            parser.error(f"raw payload not found: {raw_path}")
        try:
            payload = json.loads(raw_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            print(f"ERROR: could not parse {raw_path}: {exc}", file=sys.stderr)
            return 1
        if not isinstance(payload, dict):
            print(f"ERROR: {raw_path} does not contain a JSON object", file=sys.stderr)
            return 1
        print(f"raw payload: {raw_path}", file=sys.stderr)
    else:
        if args.max_input_tokens is not None and input_tokens > args.max_input_tokens:
            print(
                f"ERROR: corpus is ~{input_tokens} tokens, above --max-input-tokens {args.max_input_tokens}",
                file=sys.stderr,
            )
            return 2

        messages = build_messages(
        corpus,
        case_id,
        str(corpus_path),
        max_chars=args.max_input_chars,
        prompt_extra=args.prompt_extra,
    )
        prompt_chars = sum(len(m["content"]) for m in messages)
        print(f"request: 1 single-pass chat completion, {prompt_chars} prompt chars, model={args.model}",
              file=sys.stderr)

        if args.dry_run:
            print(json.dumps({"model": args.model, "base_url": args.base_url,
                              "reasoning_effort": args.reasoning_effort,
                              "json_mode": args.json_mode, "messages": len(messages),
                              "prompt_chars": prompt_chars}, indent=2))
            return 0

        api_key = load_api_key(args.api_key_env, args.env_file)
        if not api_key:
            print(
                f"ERROR: {args.api_key_env} not found in the environment or {args.env_file}",
                file=sys.stderr,
            )
            return 2

        response = call_savant(
            messages,
            api_key=api_key,
            base_url=args.base_url,
            model=args.model,
            reasoning_effort=args.reasoning_effort,
            json_mode=args.json_mode,
            max_output_tokens=args.max_output_tokens,
            timeout=args.timeout,
            stream=args.stream,
        )
        print(usage_line(response), file=sys.stderr)
        try:
            text = response_text(response)
        except ValueError as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            return 1

        try:
            payload = extract_json(text)
        except ValueError as exc:
            raw_path = out_path.with_suffix(".raw.txt")
            raw_path.parent.mkdir(parents=True, exist_ok=True)
            raw_path.write_text(text, encoding="utf-8")
            print(f"ERROR: could not parse JSON: {exc} (raw reply saved to {raw_path})", file=sys.stderr)
            return 1

    payload = normalize_payload(payload)

    from pydantic import ValidationError

    scene = None
    last_exc: ValidationError | None = None
    attempts_left = 0 if args.from_raw else max(0, args.repair_attempts)

    while True:
        try:
            scene = SceneGraph.model_validate(payload)
            break
        except ValidationError as exc:
            last_exc = exc
            if attempts_left <= 0:
                break
            attempts_left -= 1
            error_lines = [
                f"- {'.'.join(str(part) for part in err['loc'])}: {err['msg']}"
                for err in exc.errors()[:30]
            ]
            print(
                f"validation failed ({exc.error_count()} errors); requesting compact schema repair ...",
                file=sys.stderr,
            )
            repair_messages = [
                {
                    "role": "system",
                    "content": (
                        "Fix ONLY the Pydantic schema validation errors in the provided SceneGraph JSON object. "
                        "Do NOT invent new facts or alter verbatim_quote text. Output only the repaired JSON object."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        "Validation errors:\n"
                        + "\n".join(error_lines)
                        + "\n\nCurrent JSON:\n"
                        + json.dumps(payload, ensure_ascii=False)
                    ),
                },
            ]
            repair_resp = call_savant(
                repair_messages,
                api_key=api_key,
                base_url=args.base_url,
                model=args.model,
                reasoning_effort="medium",
                json_mode=args.json_mode,
                max_output_tokens=args.max_output_tokens,
                timeout=args.timeout,
                stream=args.stream,
            )
            print("repair " + usage_line(repair_resp), file=sys.stderr)
            try:
                payload = normalize_payload(extract_json(response_text(repair_resp)))
            except ValueError as repair_exc:
                print(f"ERROR: repair reply was not valid JSON: {repair_exc}", file=sys.stderr)
                break

    if scene is None and last_exc is not None:
        print(f"ERROR: scene failed schema validation ({last_exc.error_count()} errors):", file=sys.stderr)
        for error in last_exc.errors()[:25]:
            location = ".".join(str(part) for part in error["loc"])
            print(f"  - {location}: {error['msg']}", file=sys.stderr)
        if not args.from_raw:
            raw_path = out_path.with_suffix(".raw.json")
            raw_path.parent.mkdir(parents=True, exist_ok=True)
            raw_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
            print(f"raw payload saved to {raw_path}", file=sys.stderr)
        return 1

    if args.reconcile_locs:
        reconciled_payload = scene.model_dump(mode="json")
        fixed = reconcile_citation_locs(reconciled_payload, corpus_path)
        if fixed:
            print(f"reconciled {fixed} unambiguous chunk location(s) against {corpus_path}", file=sys.stderr)
            scene = SceneGraph.model_validate(reconciled_payload)

    scene = scene.recompute_stats(source_tokens=input_tokens)
    scene = SceneGraph.model_validate(scene.model_dump())

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(scene.model_dump(mode="json"), indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    stats = scene.stats
    print(
        f"OK: {out_path} | entities={stats.entity_count} events={stats.timeline_event_count} "
        f"sightlines={stats.sightline_count} tracks={stats.narrative_track_count} "
        f"contradictions={stats.contradiction_count} citations={stats.citation_count}",
        file=sys.stderr,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

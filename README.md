# CaseToForensicReconstruction

**One evidentiary record in, one defensible reconstruction out.**

CaseToForensicReconstruction turns a complete accident or inquiry record into a
courtroom-ready `SceneGraph`: the people, vessels and structures involved; where
they were and when; what each witness could see; which accounts contradict each
other and by how much; and a verbatim citation behind every factual claim.

The record is read by **SubQ Savant in a single pass** - no chunking, no
embedding index, no retrieval - and every citation is then audited by a
deterministic verifier and judged by **SubQ Snap 1.3**. Three cases ship with
the repo: **Titanic (3.09M tokens)**, **Flight 1549** and **Key Bridge**.

---

## Why chunked RAG fails at this

Forensic reconstruction is not question answering over passages. The things
that matter are relations *between* passages:

- **Cross-witness sightlines.** "Could the lookout see the iceberg from where
  the bridge was?" needs one witness's position, another's heading, a third's
  estimate of the berg's bearing, and the ship's geometry - all at once. Top-k
  retrieval returns fragments; it cannot assemble a sightline.
- **Non-local contradictions.** The Titanic record is 353 testimonies. One
  officer says the ship "did not and could not have broken in two" while a
  seaman in another document says "she parted in two." A retriever that returns
  one chunk returns one side of the contradiction. Resolving it requires both,
  plus the surrounding accounts, in the same context.
- **Absences.** What nobody said, what is missing from the record, and which
  document should have mentioned an event are invisible to similarity search:
  there is no chunk to retrieve for a thing that is not there. A single-pass
  reader can notice a silence; RAG cannot embed a non-existent passage.
- **Account boundaries.** Witness, telemetry, official and reconstructed
  accounts must stay separate - merging them is exactly the error a
  chunk-and-summarise pipeline makes. The SceneGraph keeps them as distinct
  `narrative_tracks` and logs each disagreement as a `contradiction`.

## The SubQ stack - and Contextmaxxing compliance

**Contextmaxxing rules explicitly require this three-part pattern**, and this
repository implements it end to end:

1. **SubQ Savant** (`subq-savant-latest`) does the reconstruction. It accepts
   **up to 3.11M prompt tokens in one pass**. The complete anchored corpus -
   all 353 Titanic documents, every witness page, every appendix - is sent in
   a single chat completion. **0 chunks are retrieved; 1 request does the work.**
2. **SubQ Snap** (`subq-snap-1.3`, `POST /v1/systemone`) judges the result with
   a fixed question set: `citations_grounded`, `competing_accounts_separated`
   and `reconstruction_quality` (Incomplete → Basic → Solid → Courtroom-grade).
3. **`engine/verify_citations.py`** audits every quote deterministically - no
   model involved. It checks exact and normalised quote occurrence, document
   id, and line/page location overlap against the same blinded corpus. The
   result is reproducible and is what the web viewer and the MP4 exhibit show.

Savant is the reader, Snap is the judge, and the verifier is the cross-examining
attorney. None can replace the others.

## The three cases

| Case | Blinded corpus | Docs / chunks | SceneGraph | Citation verification | Snap quality |
| --- | ---: | ---: | --- | ---: | ---: |
| **Titanic** (flagship) | **3,089,852 tokens** (3,051,146 manifest) | 353 / 2,085 | 16 events · 12 tracks · 6 contradictions · 55 citations | 34/55 (61.82%) | 2.2015 / 3 |
| Flight 1549 | 63,279 tokens (60,562 manifest) | 1 / 143 | 13 events · 4 tracks · 3 contradictions · 45 citations | 44/45 (97.78%) | 2.0982 / 3 |
| Key Bridge | 67,553 tokens (64,533 manifest) | 1 / 159 | 13 events · 3 tracks · 2 contradictions · 40 citations | 36/40 (90.00%) | 2.1303 / 3 |

**Titanic is the flagship: 3.09M tokens across 353 documents in one pass** -
47× the Key Bridge corpus and 50× Flight 1549's - producing 12 competing tracks
and 6 contradictions from a 680 km × 290 km reconstruction frame. The full
ground-truth comparison is in
[`benchmarks/GROUND_TRUTH_COMPARISON.md`](benchmarks/GROUND_TRUTH_COMPARISON.md).
We publish the misses as well as the matches: Titanic's 61.82% citation rate is
the honest cost of reconstructing from hundreds of narrative testimonies,
while the NTSB cases reach 97.78% and 90.00% against parametric records.

---

## Quick start

The project targets Python 3.12. To create the environment:

```bash
python3 -m venv .venv
.venv/bin/pip install pydantic requests tiktoken pypdf beautifulsoup4 openai
```

Set `SUBQ_API_KEY` (or put it in `/home/ubuntu/.hermes/.env`; every engine
command accepts `--api-key-env` and `--env-file`). The default API base is
`https://api.subq.ai/v1` (`--base-url` overrides it).

## 1 · Ingest - build a blinded, anchored corpus

Every document is split into chunks that carry an anchor
(`=== DOC: <doc_id> | LOC: <loc> ===`), so every later citation resolves to an
exact line range or PDF page.

```bash
# Titanic: British + US inquiry witness-day records (cached HTML under data/raw/titanic)
.venv/bin/python -m ingest.titanic

# NTSB reports: keeps only Factual Information + Appendixes
.venv/bin/python -m ingest.ntsb --report all          # flight1549 + keybridge
.venv/bin/python -m ingest.ntsb --report flight1549   # one report

# Any custom case folder: .txt/.md/.pdf/.html, recursive
.venv/bin/python -m ingest.folder path/to/my-case \
  --case-id mycase \
  --out-dir data/blinded \
  --html-selector "#inner"
```

Output: `data/blinded/<case>.txt` plus `data/blinded/<case>_manifest.json`
(document/chunk/char/token totals, source hashes and the blinding policy).
Use `--ext .txt,.pdf` to restrict file types, `--no-recursive` for a flat
folder, or `--max-tokens` to change the chunk size.

## 2 · Engine - reconstruct, verify, judge

```bash
# Whole corpus -> validated SceneGraph, ONE request (no chunking, no retrieval)
.venv/bin/python -m engine.compile_scene data/blinded/mycase.txt \
  --out examples/mycase.scene.json

# Inspect the request without spending tokens
.venv/bin/python -m engine.compile_scene data/blinded/mycase.txt --dry-run

# Re-validate/normalise an existing raw model payload
.venv/bin/python -m engine.compile_scene data/blinded/mycase.txt \
  --from-raw examples/mycase.scene.raw.json --out examples/mycase.scene.json

# Deterministic citation audit -> verify.json
.venv/bin/python engine/verify_citations.py examples/mycase.scene.json \
  --json-out examples/mycase.verify.json

# SubQ Snap 1.3 judge on /v1/systemone -> snap.json
.venv/bin/python -m engine.snap_score examples/mycase.scene.json \
  --out examples/mycase.snap.json
```

`compile_scene` refuses oversized inputs only when you pass
`--max-input-tokens` / `--max-input-chars`; otherwise the whole record goes in
one message. `verify_citations` exits non-zero with `--min-rate 0.9` or
`--fail-on-miss` when you want a CI gate.

## 3 · Web - interactive reconstruction viewer

```bash
cd web
npm install
npm run dev      # http://localhost:5173; syncs ../examples automatically
npm run build    # typecheck + production build
```

The viewer auto-discovers every `examples/*.scene.json` and pairs it with its
`*.verify.json`. Use **Load Local .scene.json** (or drag a file onto the map)
for a case that is not in `examples/`.

## 4 · Remotion - render an MP4 exhibit

```bash
cd remotion
npm install

# 38-second, 1920x1080 / 30 fps exhibit for any case
node scripts/render_case.mjs \
  --scene ../examples/titanic.scene.json \
  --verify ../examples/titanic.verify.json \
  --out ../out/titanic.mp4

# Preview compositions in Remotion Studio
npm run dev
```

Useful flags: `--still 620` for a single PNG, `--frames 0-119` for the title
card only, `--scale 0.5` for a quick draft, `--browser <path>` on hosts without
a Remotion-managed Chromium.

## End-to-end for a brand-new case

```bash
.venv/bin/python -m ingest.folder data/mycase --case-id mycase
.venv/bin/python -m engine.compile_scene data/blinded/mycase.txt
.venv/bin/python engine/verify_citations.py examples/mycase.scene.json --json-out examples/mycase.verify.json
.venv/bin/python -m engine.snap_score examples/mycase.scene.json
cd web && npm run dev
# or: cd ../remotion && node scripts/render_case.mjs \
#   --scene ../examples/mycase.scene.json \
#   --verify ../examples/mycase.verify.json --out ../out/mycase.mp4
```

## What is in the box

```
ingest/      source documents -> anchored blinded corpus + manifest
engine/      SceneGraph schema · single-pass compiler · citation verifier · Snap judge
examples/    SceneGraphs, verify reports and Snap scores for the three cases
benchmarks/  GROUND_TRUTH_COMPARISON.md - blinded reconstructions vs. published ground truth
web/         interactive React/Vite viewer (map, timeline, contradictions, citations)
remotion/    Remotion MP4 exhibit renderer
data/raw/    source PDFs and cached inquiry HTML (git-ignored)
data/blinded/ anchored corpora + manifests (git-ignored; regenerate with ingest/)
```

## Blinding

The reconstruction never sees the answer. NTSB inputs keep only
**Factual Information** and **Appendixes** - the Analysis, Conclusions,
probable cause, recommendations and Board Member Statement are stripped by PDF
outline. Titanic inputs keep only contemporaneous witness-day testimony - the
final reports and rulings are excluded. The model reconstructs from raw
evidence; the published ground truth is used only to evaluate it afterwards.

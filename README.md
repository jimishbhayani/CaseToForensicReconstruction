# CaseToForensicReconstruction

**One evidentiary record in, one defensible reconstruction out.**

- **Live Interactive Demo:** https://jimishbhayani.github.io/CaseToForensicReconstruction/
  ([Flight 1549](https://jimishbhayani.github.io/CaseToForensicReconstruction/?case=flight1549) ·
  [Titanic](https://jimishbhayani.github.io/CaseToForensicReconstruction/?case=titanic) ·
  [Key Bridge](https://jimishbhayani.github.io/CaseToForensicReconstruction/?case=keybridge))

CaseToForensicReconstruction turns a complete accident or inquiry record into a
courtroom-ready `SceneGraph`: the people, vessels and structures involved; where
they were and when; what each witness could see; which accounts contradict each
other and by how much; and a verbatim citation behind every factual claim. Each
graph can also carry a `forensic_replay` - a bow-to-stern close-up of the
structure with compartments, flooding, pitch and roll, lights, hull breakup,
ditching or bridge-span collapse - which both the web viewer and the Remotion
exhibit stage as a Dual-Stage Forensic Cutaway.

The record is read by **SubQ Savant in a single pass** (0 RAG, 0 chunking) -
no embedding index, no retrieval - and every citation is then audited by a
deterministic verifier and judged by **SubQ Snap 1.3**. Three full-docket cases
ship with the repo: **Titanic (3.05M content tokens from 353 inquiry
documents)**, **Flight 1549 (2.46M tokens from the NTSB docket `DCA09MA026`,
including FDR telemetry and the House Aviation hearing)** and **Key Bridge
(1.38M tokens from 119 NTSB docket `DCA24MM031` files)**.

---

## Why chunked RAG fails at this

Forensic reconstruction is not question answering over passages. The things
that matter are relations *between* passages:

- **Cross-witness sightlines.** "Could the lookout see the iceberg from where
  the bridge was?" needs one witness's position, another's heading, a third's
  estimate of the berg's bearing, and the ship's geometry - all at once. Top-k
  retrieval returns fragments; it cannot assemble a sightline.
- **Non-local contradictions.** The Titanic record is 353 inquiry documents.
  One officer says the ship "did not and could not have broken in two" while a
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

## The SubQ stack — built for Contextmaxxing

This repository uses **SubQ Savant** for its core single-pass long-context
reconstruction (the heart of the Contextmaxxing challenge) and pairs it with
**SubQ Snap 1.3** and a deterministic citation verifier for independent audit:

1. **SubQ Savant** (`subq-savant-latest`) does the reconstruction. It accepts
   **up to 4M prompt tokens in one pass**. The complete anchored corpus - all
   353 Titanic inquiry documents, and the full factual dockets retained by
   the NTSB ingester - is sent in a single chat completion. **0 chunks are
   retrieved; 1 request does the work.** The Titanic flagship compile used
   3,116,525 input tokens and produced 42,899 completion tokens.
2. **SubQ Snap** (`subq-snap-1.3`, `POST /v1/systemone`) judges the result with
   a fixed question set: `citations_grounded`, `competing_accounts_separated`,
   `spatial_temporal_rigor` (Inconsistent -> Schematic -> Coherent -> Rigorous)
   and `reconstruction_quality` (Incomplete -> Basic -> Solid -> Courtroom-grade).
3. **`engine/verify_citations.py`** audits every quote deterministically - no
   model involved. It checks exact and normalised quote occurrence, document
   id, and line/page location overlap against the same blinded corpus. The
   result is reproducible and is what the web viewer and the MP4 exhibit show.

Savant is the reader, Snap is the judge, and the verifier is the cross-examining
attorney. None can replace the others.

## The three cases

| Case | Blinded corpus | Docs / chunks | SceneGraph | Citation verification | Snap quality |
| --- | ---: | ---: | --- | ---: | ---: |
| **Titanic** (flagship) | **3,051,146 content tokens** (3,089,852 anchored) | 353 / 2,085 | 3 entities · 19 events · 7 tracks · 6 contradictions · 87 citations · 18 keyframes | 27/87 (31.0%) | 1.417 / 3 |
| Flight 1549 | 2,460,635 content tokens (2,577,644 anchored) | 112 / 3,882 | 3 entities · 20 events · 5 tracks · 6 contradictions · 118 citations · 20 keyframes | 101/118 (85.6%) | 2.346 / 3 |
| Key Bridge | 1,382,981 content tokens (1,505,530 anchored) | 119 / 3,584 | 2 entities · 16 events · 3 tracks · 2 contradictions · 54 citations · 16 keyframes | 36/54 (66.7%) | 1.602 / 3 |

Across all three cases Snap 1.3's `citations_grounded` ranges 0.0004-0.9999
(thresholded on the deterministic verification rate), `competing_accounts_separated`
is 0.9935-0.9998, and `spatial_temporal_rigor` is 0.962-2.143; the benchmark
scorecard carries the exact per-case values.

**Titanic is the flagship: 3.05M content tokens across 353 documents in one
pass** - 1.24x Flight 1549's corpus and 2.21x Key Bridge's - producing 7
competing tracks and 6 contradictions from a 60 km x 80 km reconstruction
frame. Its forensic replay runs a 269.1 m hull through 9 watertight
compartments, from -1° to -80° bow-down pitch, with lights out at 02:05 and the
02:15-02:18 breakup disputed by a competing `alt_track_hull_state = "intact"`
account. The other two replays are equally complete: Flight 1549's
37.57 m Airbus A320 climbs from bird ingestion at 838 m to a 933 m peak and a
+9.5° Hudson ditching flare with aft/tail flooding and evacuation; Key Bridge's
300.0 m close-up profile of M/V Dali runs through the 01:24:59 and 01:27:04
blackouts to the 01:29:09 Pier 17 impact and `bridge_span_collapsed: true`. The
full ground-truth comparison is in
[`benchmarks/GROUND_TRUTH_COMPARISON.md`](benchmarks/GROUND_TRUTH_COMPARISON.md).

We publish the misses as well as the matches: Titanic's 27/87 (31.0%) strict
citation rate is the honest cost of citing exact line ranges across 353
multi-thousand-line inquiry pages - 70/87 (80.5%) of quotes and 84/87 (96.6%)
of documents still match. The NTSB docket cases reach 85.6% (Flight 1549) and
66.7% (Key Bridge) strict verification against PDF page locations.

---

## Quick start

The project targets Python 3.12. To create the environment:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

Set `SUBQ_API_KEY` in your environment or a local `.env` file (every engine
command accepts `--api-key-env` and `--env-file`). The default API base is
`https://api.subq.ai/v1` (`--base-url` overrides it).

## 1 · Ingest - build a blinded, anchored corpus

Every document is split into chunks that carry an anchor
(`=== DOC: <doc_id> | LOC: <loc> ===`), so every later citation resolves to an
exact line range or PDF page.

```bash
# Titanic: British + US inquiry witness-day records (cached HTML under data/raw/titanic)
.venv/bin/python -m ingest.titanic

# Full NTSB dockets: docket index -> concurrent ntsb.box.com downloads
# (final and preliminary Board conclusion reports are skipped for blinding)
# indexes: web.ntsb.gov/Docket/?ntsbnumber=DCA09MA026 (Flight 1549)
#          web.ntsb.gov/Docket/?ntsbnumber=DCA24MM031 (Key Bridge)
.venv/bin/python -m ingest.ntsb_docket --case all
.venv/bin/python -m ingest.ntsb_docket --case flight1549
.venv/bin/python -m ingest.ntsb_docket --case keybridge

# Anchor and blind the downloaded docket folders
.venv/bin/python -m ingest.folder data/raw/flight1549_docket \
  --case-id flight1549_full --out-dir data/blinded
.venv/bin/python -m ingest.folder data/raw/keybridge_docket \
  --case-id keybridge_full --out-dir data/blinded

# Single NTSB report (Factual Information + Appendixes only), if needed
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
folder, or `--max-tokens` to change the chunk size. `ingest/ntsb_docket.py`
scrapes the embedded `ssrDocketData` JSON from
`web.ntsb.gov/Docket/?ntsbnumber=...`, then downloads eligible PDFs/CSVs
concurrently from `ntsb.box.com` (skipping Board conclusion reports) and
automatically generates the supplemental records configured for each shipped
case: for Key Bridge, `summarize_vdr_csv()` distils the VDR CSV into the
536-line 1-second summary (`151_VDR_0122_0131_summary.txt`, 01:22:00-01:31:00);
for Flight 1549, `summarize_fdr_archives()` distils the FDR 10B tabular
attachment into `099_FDR_10B_1Hz_telemetry.txt` (1,456 1 Hz lines) and
`fetch_house_hearing()` fetches the Feb 24, 2009 House Aviation hearing
(`140_House_Aviation_Hearing_2009_02_24_CHRG-111hhrg47866.txt`). Pass
`--skip-supplements` for raw docket downloads only.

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

Reproduce a shipped case end to end (Titanic shown):

```bash
.venv/bin/python -m engine.compile_scene data/blinded/titanic.txt \
  --case-id titanic --out examples/titanic.scene.json
.venv/bin/python engine/verify_citations.py examples/titanic.scene.json \
  --corpus data/blinded/titanic.txt --json-out examples/titanic.verify.json
.venv/bin/python -m engine.snap_score examples/titanic.scene.json \
  --verify examples/titanic.verify.json --out examples/titanic.snap.json
```

`compile_scene` refuses oversized inputs only when you pass
`--max-input-tokens` / `--max-input-chars`; otherwise the whole record goes in
one message, normalises and chronologically sorts `forensic_replay` keyframes,
and reconciles unambiguous single-match chunk anchors (`--no-reconcile-locs`
disables this). `verify_citations` exits non-zero with `--min-rate 0.9` or
`--fail-on-miss` when you want a CI gate.

## 3 · Web - interactive reconstruction viewer

```bash
cd web
npm install
npm run dev      # http://localhost:5173; syncs ../examples automatically
npm run build    # typecheck + production build
```

The viewer auto-discovers every `examples/*.scene.json` and pairs it with its
`*.verify.json`. Use **Load Local .scene.json** (or drag a file onto the stage)
for a case that is not in `examples/`.

Two views:

- **Forensic Cutaway** - the default when a scene carries `forensic_replay`
  (`web/src/components/ForensicStageView.tsx`, with `ForensicTab.tsx` for the
  inspector). Dual-stage: a top-down close-up encounter view over a
  longitudinal side-elevation cross-section, with compartment flooding (click a
  compartment to inspect it), lights-out states, hull breakup and stern
  rotation, funnel falls, bridge-span collapse and the A320 glide/ditching
  profile. A **Primary / Compare** switch overlays a competing account as a
  dashed cyan hull.
- **Tactical Radar Map** - the plan-view map scaled to `map_bounds`, with
  landmarks, entities, narrative tracks, sightlines, contradictions and
  per-citation verification.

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

When the scene carries `forensic_replay`, the reconstruction act renders the
same Dual-Stage Forensic Cutaway as the web viewer
(`remotion/src/components/ForensicStage.tsx`: top-down encounter,
side-elevation cross-section, regional radar, live telemetry, competing-accounts
card and cinema ticker); otherwise it falls back to the tactical map. The three
shipped exhibits - `out/titanic.mp4`, `out/flight1549.mp4` and
`out/keybridge.mp4` - are 1920x1080, 30 fps, 38 seconds.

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
ingest/      source documents -> anchored blinded corpus + manifest; ntsb_docket.py for full NTSB dockets
engine/      SceneGraph schema (incl. forensic_replay) · single-pass compiler · citation verifier · Snap judge
examples/    SceneGraphs, verify reports and Snap scores for the three cases
benchmarks/  GROUND_TRUTH_COMPARISON.md - blinded reconstructions vs. published ground truth
web/         interactive React/Vite viewer: Dual-Stage Forensic Cutaway + Tactical Radar Map
remotion/    Remotion 1080p MP4 exhibit renderer (ForensicStage)
out/         rendered 1080p MP4 exhibits and still frames
data/raw/    source dockets, PDFs and cached inquiry HTML (git-ignored)
data/blinded/ anchored corpora + manifests (git-ignored; regenerate with ingest/)
```

## Blinding

The reconstruction never sees the answer. Full NTSB dockets keep every factual
group report, exhibit and telemetry file, but final and preliminary Board
conclusion reports, probable-cause statements and investigative updates are
skipped at download time by `ingest/ntsb_docket.py`. Titanic inputs keep only
the contemporaneous witness-day record - the final reports and rulings are
excluded. The model reconstructs from raw evidence; the published ground truth
is used only to evaluate it afterwards.

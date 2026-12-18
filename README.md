# DocketReplay

**Complete case records in. Detailed forensic reconstructions out.**

- **Live Interactive Demo:** https://jimishbhayani.github.io/docket-replay/
  ([Flight 1549 (Hero)](https://jimishbhayani.github.io/docket-replay/?case=flight1549) ·
  [Titanic](https://jimishbhayani.github.io/docket-replay/?case=titanic) ·
  [Key Bridge](https://jimishbhayani.github.io/docket-replay/?case=keybridge))
- **Narrated 1080p Exhibit (111s):** [Watch Flight 1549 Narrated Video (`docket-replay-flight1549.mp4`)](https://github.com/jimishbhayani/docket-replay/blob/main/docs/assets/docket-replay-flight1549.mp4?raw=1)
- **Contest Track:** SubQ Contextmaxxing Competition (`#BuiltWithSavant`) — **Best Document Intelligence**

[![DocketReplay — Flight 1549 Dual-Stage Forensic Cutaway (click to watch 111s narrated exhibit)](docs/assets/flight1549_still.png)](https://github.com/jimishbhayani/docket-replay/blob/main/docs/assets/docket-replay-flight1549.mp4?raw=1)


https://github.com/user-attachments/assets/0deb1423-473a-429e-81a3-f4412578afb3


<details>
<summary>More exhibit stills: Titanic (3.05M tok) &amp; Key Bridge (1.38M tok)</summary>

| Titanic (`3.05M` tokens · `80.5%` verified) | Key Bridge (`1.38M` tokens · `66.7%` verified) |
| :---: | :---: |
| ![Titanic Dual-Stage Cutaway](docs/assets/titanic_still.png) | ![Key Bridge Dual-Stage Cutaway](docs/assets/keybridge_still.png) |

</details>

```mermaid
flowchart LR
    A["Blinded Primary Docket<br/>(1.38M–3.05M content tokens)"] --> B["SubQ Savant 1-Pass<br/>(0 RAG · 0 chunking · ~$0.29–$0.33)"]
    B --> C["Deterministic Verifier + SubQ Snap 1.3<br/>(Quote/Loc Audit + 4-Axis Rubric)"]
    C --> D["Interactive Web Cutaway &amp; Radar Map<br/>+ 1080p Remotion Exhibits"]
```

**DocketReplay** turns a complete accident or inquiry record into a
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
ship with the repo: **Flight 1549 (hero case — 2.46M content tokens from
112 NTSB docket `DCA09MA026` files, including 1 Hz FDR telemetry and the House
Aviation hearing)**, **Titanic (3.05M tokens from 353 inquiry documents)**,
and **Key Bridge (1.38M tokens from 119 NTSB docket `DCA24MM031` files)**.

> **Strictly Blinded:** `ingest/` strips final and preliminary Board conclusion
> reports, probable-cause rulings, and investigative updates at download time.
> Savant never sees the published verdict—it reconstructs purely from raw
> witness, telemetry, and factual exhibits.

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
| **Flight 1549** (hero) | **2,460,635 content tokens** (2,577,644 anchored) | 112 / 3,882 | 3 entities · 20 events · 5 tracks · 6 contradictions · 118 citations · 20 keyframes | **101/118 (85.6%)** | **2.346 / 3** |
| Titanic | 3,051,146 content tokens (3,089,852 anchored) | 353 / 2,085 | 3 entities · 19 events · 7 tracks · 6 contradictions · 87 citations · 18 keyframes | 70/87 (80.5%) | 2.090 / 3 |
| Key Bridge | 1,382,981 content tokens (1,505,530 anchored) | 119 / 3,584 | 2 entities · 16 events · 3 tracks · 2 contradictions · 54 citations · 16 keyframes | 36/54 (66.7%) | 1.602 / 3 |

Across all three cases Snap 1.3's `citations_grounded` is **0.9999** (Flight 1549),
**0.9989** (Titanic), and **0.0058** (Key Bridge, 2 citations shy of the `0.70`
threshold); `competing_accounts_separated` stays **0.9985–0.9998**, and
`spatial_temporal_rigor` spans **0.962–2.143** (`benchmarks/GROUND_TRUTH_COMPARISON.md`).

**Flight 1549 is our hero case:** 112 primary files (factual group reports,
1 Hz FDR multi-channel telemetry, and the Feb 24, 2009 House Aviation hearing)
synthesized in one `~$0.29` Savant pass (`2.60M` prompt / `54.3K` completion
tokens) into 20 events, 5 competing tracks, 6 contradictions, and a 37.57 m A320
climb/glide/Hudson ditching cutaway (`85.6%` citations strictly verified,
`94.9%` quote match). **Titanic** (`~$0.33` cold) scales to **3.05M content
tokens across 353 inquiry files**, reconstructing 7 tracks and the 02:15–02:18
breakup dispute (`80.5%` verified after deterministic chunk-location
reconciliation); **Key Bridge** tracks M/V *Dali*'s two blackouts, anchor drop,
and 01:29:09 Pier 17 impact. Full comparison in
[`benchmarks/GROUND_TRUTH_COMPARISON.md`](benchmarks/GROUND_TRUTH_COMPARISON.md).

We publish the misses alongside the matches: Key Bridge's 36/54 (66.7%) and
Titanic's 70/87 (80.5%) are measured deterministically with zero pruning of
unmatched citations.

### Single-Window 64K BM25 RAG vs. 1-Pass Savant (All 3 Cases)

[`benchmarks/rag_baseline.py`](benchmarks/rag_baseline.py) runs deterministic
BM25 across 13 forensic queries, caps retrieved chunks at `64,000` tokens
(`2.1%–4.2%` of each docket), and runs the exact same `compile_scene.py`
pipeline:

| Case | Mode | Context Read | Cited Docs | Events | Sightlines | Contradictions |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| **Flight 1549** | `64K BM25 RAG` | 63,993 (2.5%) | 11 | 8 | 0 | 2 |
| **Flight 1549** | **1-Pass Savant** | **2,577,644 (100%)** | **21** | **20** | **1** | **6** |
| **Titanic** | `64K BM25 RAG` | 63,823 (2.1%) | 12 | 5 | 1 | 3 |
| **Titanic** | **1-Pass Savant** | **3,089,852 (100%)** | **34** | **19** | **5** | **6** |
| **Key Bridge** | `64K BM25 RAG` | 63,978 (4.2%) | 9 | 7 | 0 | 1 |
| **Key Bridge** | **1-Pass Savant** | **1,505,530 (100%)** | **12** | **16** | **0** | **2** |

Within its 64K slice, BM25 RAG still cites accurately (`98.4%–100%`), yet drops
**56%–74% of timeline events** and **50%–67% of cross-document contradictions**
because the conflicting passages never entered the top-k window.

---

## Honest limits

- **Verbatim occurrence vs. semantic truth:** `verify_citations.py` confirms literal quote presence in the cited `doc_id` and chunk/page overlap—not semantic correctness of every inferred interpretation.
- **Unpruned `not_found` misses:** Missing matches can reflect PDF line-wrap or extraction artifacts rather than fabricated quotes; unmatched citations are reported openly without pruning.
- **Key Bridge coverage:** Key Bridge (`66.7%` verified, 2 citations shy of Snap's `0.70` threshold) currently has `0` `official` tracks and `0` sightlines (vs. `5` on Titanic and `1` on Flight 1549).

## Blinding

The reconstruction never sees the answer. Full NTSB dockets keep every factual group report, exhibit and telemetry file, but final and preliminary Board conclusion reports, probable-cause statements and investigative updates are skipped at download time by `ingest/ntsb_docket.py`. Titanic inputs keep only the contemporaneous witness-day record—the final reports and rulings are excluded. The model reconstructs from raw evidence; published ground truth is used only to evaluate it afterwards.

---

## Quick start

The project targets Python 3.12 with `SUBQ_API_KEY` set in your environment or a local `.env` file (`--base-url` overrides `https://api.subq.ai/v1`).

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt

# End-to-end for a brand-new case
.venv/bin/python -m ingest.folder data/mycase --case-id mycase
.venv/bin/python -m engine.compile_scene data/blinded/mycase.txt
.venv/bin/python engine/verify_citations.py examples/mycase.scene.json --json-out examples/mycase.verify.json
.venv/bin/python -m engine.snap_score examples/mycase.scene.json --verify examples/mycase.verify.json --out examples/mycase.snap.json
cd web && npm install && npm run dev
```

<details>
<summary>1 · Ingest — build a blinded, anchored corpus</summary>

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

</details>

<details>
<summary>2 · Engine — reconstruct, verify, judge</summary>

```bash
# Whole corpus -> validated SceneGraph, ONE request (no chunking, no retrieval)
.venv/bin/python -m engine.compile_scene data/blinded/mycase.txt \
  --out examples/mycase.scene.json

# Inspect the request without spending tokens
.venv/bin/python -m engine.compile_scene data/blinded/mycase.txt --dry-run

# Re-validate/normalize an existing raw model payload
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
one message, normalizes and chronologically sorts `forensic_replay` keyframes,
and reconciles unambiguous single-match chunk anchors (`--no-reconcile-locs`
disables this). `verify_citations` exits non-zero with `--min-rate 0.9` or
`--fail-on-miss` when you want a CI gate.

</details>

<details>
<summary>3 · Web — interactive reconstruction viewer</summary>

```bash
cd web
npm install
npm run dev      # http://localhost:5173; syncs ../examples automatically
npm run build    # typecheck + production build
```

The viewer auto-discovers every `examples/*.scene.json` and pairs it with its
`*.verify.json` and `*.snap.json`. Use **Load Local .scene.json** (or drag a
file onto the stage) for a case that is not in `examples/`.

Two views:

- **Forensic Cutaway** - the default when a scene carries `forensic_replay`
  (`web/src/components/ForensicStageView.tsx`, with `ForensicTab.tsx` for the
  inspector). Dual-stage: a top-down close-up encounter view over a
  longitudinal side-elevation cross-section, with compartment flooding (click a
  compartment to inspect it), lights-out states, hull breakup and stern
  rotation, funnel falls, bridge-span collapse and the A320 glide/ditching
  profile. A **Primary / Compare** switch overlays a competing account as a
  dashed cyan track/hull.
- **Tactical Radar Map** - the plan-view map scaled to `map_bounds`, with
  landmarks, entities, narrative tracks, sightlines, contradictions and
  per-citation verification.

</details>

<details>
<summary>4 · Remotion — render a 1080p MP4 exhibit</summary>

```bash
cd remotion
npm install

# 111-second, 1920x1080 / 30 fps exhibit for any case
node scripts/render_case.mjs \
  --scene ../examples/flight1549.scene.json \
  --verify ../examples/flight1549.verify.json \
  --out ../out/docket-replay-flight1549.mp4

# Preview compositions in Remotion Studio
npm run dev
```

When the scene carries `forensic_replay`, the reconstruction act renders the
same Dual-Stage Forensic Cutaway as the web viewer
(`remotion/src/components/ForensicStage.tsx`: top-down encounter,
side-elevation cross-section, regional radar, live telemetry, competing-accounts
card and cinema ticker); otherwise it falls back to the tactical map. The
narrated Flight 1549 exhibit (`out/docket-replay-flight1549.mp4` and
`docs/assets/docket-replay-flight1549.mp4`) is 1920x1080, 30 fps, 111 seconds
(6 cards / 3,330 frames).

Useful flags: `--still 620` for a single PNG, `--frames 0-119` for the title
card only, `--scale 0.5` for a quick draft, `--browser <path>` on hosts without
a Remotion-managed Chromium.

</details>

<details>
<summary>What is in the box</summary>

```
ingest/      source documents -> anchored blinded corpus + manifest; ntsb_docket.py for full NTSB dockets
engine/      SceneGraph schema (incl. forensic_replay) · single-pass compiler · citation verifier · Snap judge
examples/    SceneGraphs, verify reports and Snap scores for the three cases
benchmarks/  GROUND_TRUTH_COMPARISON.md - blinded reconstructions vs. published ground truth + 64K RAG baseline
web/         interactive React/Vite viewer: Dual-Stage Forensic Cutaway + Tactical Radar Map
remotion/    Remotion 1080p MP4 exhibit renderer (ForensicStage + CaseExhibit)
docs/assets/ hero stills and narrated Flight 1549 exhibit MP4
out/         rendered 1080p MP4 exhibits and still frames
data/raw/    source dockets, PDFs and cached inquiry HTML (git-ignored)
data/blinded/ anchored corpora + manifests (git-ignored; regenerate with ingest/)
```

</details>

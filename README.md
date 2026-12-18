# DocketReplay

**Complete case records in. Detailed forensic reconstructions out.**

- **Live Interactive Demo:** https://jimishbhayani.github.io/docket-replay/
  ([Flight 1549](https://jimishbhayani.github.io/docket-replay/?case=flight1549) ·
  [Titanic](https://jimishbhayani.github.io/docket-replay/?case=titanic) ·
  [Key Bridge](https://jimishbhayani.github.io/docket-replay/?case=keybridge))
- **Narrated 1080p Exhibit (111s):** [Watch Flight 1549 Narrated Video (`docket-replay-flight1549.mp4`)](https://github.com/jimishbhayani/docket-replay/blob/main/docs/assets/docket-replay-flight1549.mp4?raw=1)

https://github.com/user-attachments/assets/0deb1423-473a-429e-81a3-f4412578afb3

<details>
<summary>More exhibit stills: Titanic (3.05M tok) &amp; Key Bridge (1.38M tok)</summary>

| Titanic (`3.05M` tokens · `80.5%` verified) | Key Bridge (`1.38M` tokens · `66.7%` verified) |
| :---: | :---: |
| ![Titanic Dual-Stage Cutaway](docs/assets/titanic_still.png) | ![Key Bridge Dual-Stage Cutaway](docs/assets/keybridge_still.png) |

</details>

**DocketReplay** turns massive, multi-document accident or inquiry dockets into an
interactive forensic reconstruction (`SceneGraph`). It maps out the people,
vehicles, and structures involved, tracks where they were over time, checks who
could actually see what, flags where accounts clash, and backs every claim with
a verbatim quote from the record. When a case includes physical structures or
telemetry, it also builds a step-by-step `forensic_replay`—modeling structural
state, attitude, and damage over time (such as an aircraft ditching, a hull
breaking apart, or a bridge span collapsing). You can explore the
reconstruction interactively in the web viewer, or export it as a 1080p
Remotion video exhibit in one step.

**SubQ Savant** reads the entire docket in a single pass with no chunking,
embeddings, or retrieval. A deterministic verifier then checks every quoted
citation against the source files, while **SubQ Snap 1.3** scores the
reconstruction on grounding, account separation, spatial-temporal rigor, and
overall quality, surfacing the audit live alongside the replay.

Three real-world dockets ship with the repo:
**[Flight 1549](https://web.ntsb.gov/Docket/?ntsbnumber=DCA09MA026)** (`2.46M`
content tokens across 112 NTSB files, including 1 Hz FDR telemetry and the
[House Aviation hearing](https://www.govinfo.gov/content/pkg/CHRG-111hhrg47866/html/CHRG-111hhrg47866.htm)),
**[Titanic](https://www.titanicinquiry.org)** (`3.05M` tokens across 353 British
and U.S. inquiry documents), and
**[Key Bridge](https://web.ntsb.gov/Docket/?ntsbnumber=DCA24MM031)** (`1.38M`
tokens across 119 NTSB files).

```mermaid
flowchart LR
    A["Blinded Case Docket<br/>(Multi-Million-Token Records)"] --> B["SubQ Savant (Single Pass)<br/>(No RAG · No chunking)"]
    B --> C["Verifier + SubQ Snap 1.3<br/>(Quote Check + 4-Axis Score)"]
    C --> D["Interactive Reconstruction<br/>(+ 1-Step 1080p Video Exhibit)"]
```

> **Strictly Blinded:** `ingest/` strips final and preliminary Board conclusion
> reports, probable-cause rulings, and investigative updates at download time.
> Savant never sees the published verdict—it reconstructs purely from raw
> witness, telemetry, and factual exhibits.

---

## Why chunked RAG fails at this

Forensic reconstruction is not question answering over isolated passages—what
matters are the relations *across* documents:

- **Cross-witness sightlines.** Answering whether one observer could actually see
  a hazard from another witness's position requires combining separate
  locations, headings, bearings, and structure geometry at once (for example,
  checking bridge-to-lookout visibility against iceberg bearing on *Titanic*).
  Top-k retrieval pulls fragments; it cannot assemble a full sightline.
- **Non-local contradictions.** Catching conflicting claims across hundreds of
  pages requires holding both sides plus their surrounding context in view at
  once (for example, an officer denying a hull breakup while a seaman in another
  transcript reports it on *Titanic*, or crew recall differing from 1 Hz
  flight-data telemetry on *Flight 1549*). Top-k retrieval surfaces one
  fragment; it cannot resolve a dispute split across documents.
- **Absences.** What nobody said, what is missing from a log, and which record
  should have mentioned an event are invisible to similarity search—there is no
  chunk to retrieve for a silence. A single-pass reader can spot an omission;
  RAG cannot embed a passage that is not there.
- **Account boundaries.** Witness testimony, sensor telemetry, and official
  submissions must stay separate—merging them is the classic failure mode of
  chunk-and-summarize pipelines. DocketReplay keeps them as distinct
  `narrative_tracks` and logs each disagreement as a `contradiction`.

When we benchmarked a **64K BM25 RAG** baseline against single-pass Savant
across all three dockets (`benchmarks/rag_baseline.py`), RAG dropped
**56%–74% of timeline events** and **50%–67% of cross-document contradictions**
because the conflicting passages never made it into the retrieved window.

## How the SubQ stack fits together

DocketReplay pairs **SubQ Savant**'s 4M-token single-pass synthesis with
**SubQ Snap 1.3** and a deterministic citation verifier so every reconstruction
is both comprehensive and auditable:

1. **SubQ Savant** (`subq-savant-latest`) reads the full anchored corpus in a
   **4M-token context window**—no chunking, no vector index, and no retrieval—to
   produce the `SceneGraph` in one request. For example, *Flight 1549*
   compiles 112 files plus 1 Hz FDR telemetry (`2.60M` prompt tokens) in one
   pass, and *Titanic* fits all 353 inquiry documents (`3.12M` input tokens)
   into a single completion.
2. **SubQ Snap** (`subq-snap-1.3`, `POST /v1/systemone`) independently evaluates
   the output on a fixed 4-axis rubric: `citations_grounded`,
   `competing_accounts_separated`, `spatial_temporal_rigor` (Inconsistent →
   Schematic → Coherent → Rigorous), and `reconstruction_quality` (Incomplete →
   Basic → Solid → Courtroom-grade). Scores are saved to `*.snap.json` and
   surfaced live in the web viewer alongside the replay.
3. **`engine/verify_citations.py`** runs a deterministic, model-free check on
   every quoted claim against the blinded corpus, verifying exact and
   normalized text matches, `doc_id`, and line/page overlap. Its results drive
   the verification badges in both the web viewer and the video exhibit.

Each layer covers what the others cannot: Savant synthesizes the full record
without losing cross-document context, the verifier proves every quote exists in
the source files, and Snap scores whether the resulting timeline and competing
accounts hold together.

## The three cases

| Case | Blinded corpus | Docs / chunks | SceneGraph | Citation verification | Snap quality |
| --- | ---: | ---: | --- | ---: | ---: |
| **Flight 1549** | **2,460,635 content tokens** (2,577,644 anchored) | 112 / 3,882 | 3 entities · 20 events · 5 tracks · 6 contradictions · 118 citations · 20 keyframes | **101/118 (85.6%)** | **2.346 / 3** |
| Titanic | 3,051,146 content tokens (3,089,852 anchored) | 353 / 2,085 | 3 entities · 19 events · 7 tracks · 6 contradictions · 87 citations · 18 keyframes | 70/87 (80.5%) | 2.090 / 3 |
| Key Bridge | 1,382,981 content tokens (1,505,530 anchored) | 119 / 3,584 | 2 entities · 16 events · 3 tracks · 2 contradictions · 54 citations · 16 keyframes | 36/54 (66.7%) | 1.602 / 3 |

Across all three cases, Snap 1.3's `citations_grounded` scores **0.9999**
(Flight 1549), **0.9989** (Titanic), and **0.0058** (Key Bridge);
`competing_accounts_separated` holds at **0.9985–0.9998**, and
`spatial_temporal_rigor` spans **0.962–2.143**. Full details are in
[`benchmarks/GROUND_TRUTH_COMPARISON.md`](benchmarks/GROUND_TRUTH_COMPARISON.md).

- **Flight 1549 (`DCA09MA026`):** 112 primary files (factual group reports,
  1 Hz FDR telemetry, and the Feb 24, 2009 House Aviation hearing) compiled in
  one `~$0.29` Savant pass (`2.60M` prompt / `54.3K` completion tokens) into 20
  events, 5 competing tracks, 6 contradictions, and a 37.57 m A320 climb,
  glide, and Hudson ditching cutaway (`85.6%` strictly verified, `94.9%` quote
  match).
- **Titanic (`1912 Inquiries`):** 353 British and U.S. inquiry documents
  (`3.05M` content tokens, `~$0.33` cold) reconstructed into 7 tracks and the
  02:15–02:18 hull breakup dispute (`80.5%` verified after deterministic
  chunk-location reconciliation).
- **Key Bridge (`DCA24MM031`):** 119 NTSB files (`1.38M` content tokens)
  tracking M/V *Dali*'s two blackouts, anchor drop, and 01:29:09 Pier 17
  impact.

### Single-Window 64K BM25 RAG vs. 1-Pass Savant (All 3 Cases)

[`benchmarks/rag_baseline.py`](benchmarks/rag_baseline.py) runs deterministic
BM25 across 13 forensic queries, caps retrieved chunks at `64,000` tokens
(`2.1%–4.2%` of each docket), and runs the exact same `compile_scene.py`
pipeline:

<table>
  <thead>
    <tr>
      <th rowspan="2" align="left">Metric</th>
      <th colspan="2" align="center">Flight 1549</th>
      <th colspan="2" align="center">Titanic</th>
      <th colspan="2" align="center">Key Bridge</th>
    </tr>
    <tr>
      <th align="right"><code>64K RAG</code></th>
      <th align="right"><strong>Savant</strong></th>
      <th align="right"><code>64K RAG</code></th>
      <th align="right"><strong>Savant</strong></th>
      <th align="right"><code>64K RAG</code></th>
      <th align="right"><strong>Savant</strong></th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Context Read</strong></td>
      <td align="right">64.0K (2.5%)</td>
      <td align="right"><strong>2.58M (100%)</strong></td>
      <td align="right">63.8K (2.1%)</td>
      <td align="right"><strong>3.09M (100%)</strong></td>
      <td align="right">64.0K (4.2%)</td>
      <td align="right"><strong>1.51M (100%)</strong></td>
    </tr>
    <tr>
      <td><strong>Cited Docs</strong></td>
      <td align="right">11</td>
      <td align="right"><strong>21</strong></td>
      <td align="right">12</td>
      <td align="right"><strong>34</strong></td>
      <td align="right">9</td>
      <td align="right"><strong>12</strong></td>
    </tr>
    <tr>
      <td><strong>Events</strong></td>
      <td align="right">8</td>
      <td align="right"><strong>20</strong></td>
      <td align="right">5</td>
      <td align="right"><strong>19</strong></td>
      <td align="right">7</td>
      <td align="right"><strong>16</strong></td>
    </tr>
    <tr>
      <td><strong>Sightlines</strong></td>
      <td align="right">0</td>
      <td align="right"><strong>1</strong></td>
      <td align="right">1</td>
      <td align="right"><strong>5</strong></td>
      <td align="right">0</td>
      <td align="right"><strong>0</strong></td>
    </tr>
    <tr>
      <td><strong>Contradictions</strong></td>
      <td align="right">2</td>
      <td align="right"><strong>6</strong></td>
      <td align="right">3</td>
      <td align="right"><strong>6</strong></td>
      <td align="right">1</td>
      <td align="right"><strong>2</strong></td>
    </tr>
    <tr>
      <td><strong>Claims Cited</strong></td>
      <td align="right">58</td>
      <td align="right"><strong>118</strong></td>
      <td align="right">61</td>
      <td align="right"><strong>87</strong></td>
      <td align="right">56</td>
      <td align="right"><strong>54</strong></td>
    </tr>
    <tr>
      <td><strong>Verified Quotes</strong></td>
      <td align="right">58</td>
      <td align="right"><strong>101</strong></td>
      <td align="right">60</td>
      <td align="right"><strong>70</strong></td>
      <td align="right">56</td>
      <td align="right"><strong>36</strong></td>
    </tr>
  </tbody>
</table>

Because `64K BM25 RAG` only sees `2.1%–4.2%` of each docket, it drops
**56%–74% of timeline events** and **50%–67% of cross-document contradictions**
sitting in the remaining **95.8%–97.9%** of the record.

---

## Honest limits

- **Verbatim occurrence vs. semantic truth:** `verify_citations.py` confirms literal quote presence in the cited `doc_id` and chunk/page overlap—not semantic correctness of every inferred interpretation.
- **Unpruned PDF artifacts:** Unmatched citations (`not_found`) are reported without pruning and can stem from PDF line-wrap or extraction artifacts in scanned docket documents rather than fabricated quotes.
- **Docket-level gaps:** When the underlying blinded record lacks an official track or witness sightlines, the reconstruction surfaces those gaps directly (for example, *Key Bridge* at `66.7%` verification with `0` official tracks and `0` sightlines, compared to `5` on *Titanic* and `1` on *Flight 1549*).

## Blinding

DocketReplay only ever sees raw primary evidence, never the final verdict.
Conclusion reports, probable-cause rulings, and investigative updates are
filtered out during ingestion before the corpus is assembled, keeping any case
grounded strictly in witness testimony, sensor telemetry, and factual exhibits.
Those excluded official reports are only brought back afterward in
[`benchmarks/GROUND_TRUTH_COMPARISON.md`](benchmarks/GROUND_TRUTH_COMPARISON.md)
to check how closely the blinded reconstructions match the historical record,
and are never seen during ingestion, compilation, or automated scoring.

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
case: for Key Bridge, `summarize_vdr_csv()` distills the VDR CSV into the
536-line 1-second summary (`151_VDR_0122_0131_summary.txt`, 01:22:00-01:31:00);
for Flight 1549, `summarize_fdr_archives()` distills the FDR 10B tabular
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
docs/assets/ exhibit stills and narrated Flight 1549 MP4
out/         rendered 1080p MP4 exhibits and still frames
data/raw/    source dockets, PDFs and cached inquiry HTML (git-ignored)
data/blinded/ anchored corpora + manifests (git-ignored; regenerate with ingest/)
```

</details>

# DocketReplay Exhibit · Remotion MP4 exporter

Renders a `DocketReplay` `SceneGraph` (plus optional
`verify.json` citation report) into a 1920×1080 / 30 fps forensic exhibit video
with Remotion.

The exhibit is a 111-second, 3,330-frame composition in six cards:

| Frames | Time | Card |
| --- | --- | --- |
| 0–389 | 0–13 s | **Docket Replay brand:** wordmark, tagline, `#BuiltWithSavant`, animated radar/dossier motif |
| 390–869 | 13–29 s | **The problem:** conflicting sources across aviation, maritime, legal and insurance; fragmented RAG vs. a single-pass evidence graph |
| 870–1439 | 29–48 s | **Docket context:** the Flight 1549 record (112 raw files, 1 Hz FDR, interviews, House hearing, blinded of conclusions) and the questions that must reconcile |
| 1440–2309 | 48–77 s | **Forensic reconstruction:** the dual-stage cutaway (top-down encounter + longitudinal cross-section), regional radar, telemetry, contradictions and the cinema ticker |
| 2310–2789 | 77–93 s | **Audit summary:** 112 source documents, 2.46M tokens (~$0.29 uncached), 20 events, 5 tracks, 6 contradictions, 85.6% citations verified (101/118), Snap 1.3 2.35/3 |
| 2790–3329 | 93–111 s | **Why 4M context:** 64K BM25 RAG vs. one 4M-context pass, plus the live demo URL |

## Install

```bash
cd remotion
npm install
```

## Render a case

```bash
node scripts/render_case.mjs \
  --scene ../examples/flight1549.scene.json \
  --verify ../examples/flight1549.verify.json \
  --out ../out/docket-replay-flight1549.mp4
```

`--scene` is required, `--verify` is optional (the ticker then shows
`UNVERIFIED` badges instead of the green check) and `--out` is required.

### All flags

```
--scene <path>       SceneGraph JSON (required)
--verify <path>      verify.json citation report (optional)
--out <path>         Output MP4 path (required; .png path when --still is used)
--browser <path>     Chromium/Chrome executable to use
--gl <renderer>      OpenGL backend (default: swangle)
--concurrency <n>    Parallel browser tabs (default: auto)
--crf <n>            H.264 CRF quality (default: 18)
--scale <n>          Render scale 0.1-1 (default: 1)
--frames <a-b>       Render only a frame range, e.g. 0-119
--still <frame>      Render one frame as PNG instead of a video
--log <level>        verbose | info | warn | error (default: info)
```

Examples:

```bash
# quick single frame while iterating on the design
node scripts/render_case.mjs --scene ../examples/flight1549.scene.json \
  --verify ../examples/flight1549.verify.json --out ../out/still.png --still 1800

# first 4 seconds only (the title card)
node scripts/render_case.mjs --scene ../examples/flight1549.scene.json \
  --out ../out/title.mp4 --frames 0-119
```

## Browser handling on ARM Linux

Remotion renders with Chrome Headless Shell. The render script resolves a
browser in this order:

1. `--browser <path>`
2. `REMOTION_BROWSER_EXECUTABLE` environment variable
3. Remotion's own Chrome Headless Shell from `node_modules/.remotion`
   (downloaded by `ensureBrowser()` on first use)
4. Playwright Chromium from `~/.cache/ms-playwright` (handy on ARM hosts where
   Playwright is already provisioned)
5. A system Chromium/Chrome (`/usr/bin/chromium`, `/snap/bin/chromium`, …)

If the Remotion download is unavailable (offline host), set `--browser` or
`REMOTION_BROWSER_EXECUTABLE` to an existing Chromium build. The renderer runs
with the `swangle` OpenGL backend by default, which works without a GPU.

## Remotion Studio

```bash
npm run dev
```

The composition `CaseExhibit` takes `{ scene, verify }` as input props. In the
studio you can load them with `--props`, e.g. a JSON file containing
`{"scene": {...}, "verify": {...}}`:

```bash
npx remotion studio --props=./props.json
```

## Layout

```
remotion/
  package.json
  tsconfig.json
  remotion.config.ts
  scripts/render_case.mjs     # CLI: bundle + selectComposition + renderMedia
  src/
    index.ts                  # registerRoot
    Root.tsx                  # <Composition id="CaseExhibit" ...>
    CaseExhibit.tsx           # six-card sequence (3330 frames)
    theme.ts                  # palette, fonts, event/track colors
    components/
      DocketReplayCard.tsx    # card 1 · brand opener with radar/dossier motif
      ProblemCard.tsx         # card 2 · RAG fragments vs. single-pass graph
      DocketContextCard.tsx   # card 3 · the record, the questions to reconcile
      TitleCard.tsx           # legacy case title card
      Reconstruction.tsx      # card 4 router: ForensicStage when forensic_replay exists, else the tactical map
      ForensicStage.tsx       # dual-stage close-up replay: top-down encounter + side-elevation cross-section,
                              # regional radar, live telemetry, competing-accounts card, cinema ticker
      MapPanel.tsx            # tactical map (grid, camera, landmarks, entities, tracks, sightlines)
      AuditSummary.tsx        # card 5 · run ledger, verification breakdown, Snap score
      WhyFourMCard.tsx        # card 6 · 64K RAG vs. 4M single pass benchmark
      ui.tsx                  # shared panel / chip / backdrop primitives
    lib/
      exhibitFacts.ts         # case-level display facts (corpus size, cost, benchmark...)
      animate.ts              # frame-driven entrance/exit helpers
      types.ts                # SceneGraph + ForensicReplay + verify.json types
      forensicInterp.ts       # smooth sampling of ForensicKeyframe values (continuous + discrete)
      interpolate.ts          # ported from web/src/lib/interpolate.ts
      map.ts                  # ported from web/src/lib/map.ts
      timeline.ts             # event/track time normalization + pose sampling
      timewarp.ts             # adaptive time compression for the playback
      format.ts               # number/time formatting
      verify.ts               # joins citations to verify.json results
```

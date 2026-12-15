# Case Exhibit · Remotion MP4 exporter

Renders a `CaseToForensicReconstruction` `SceneGraph` (plus optional
`verify.json` citation report) into a 1920×1080 / 30 fps forensic exhibit video
with Remotion.

The exhibit is a 38-second, 1140-frame composition in three acts:

| Frames | Time | Scene |
| --- | --- | --- |
| 0–119 | 0–4 s | **Forensic case title card** — case title, date, location, source-token badge, citation verification rate |
| 120–989 | 4–33 s | **Tactical courtroom reconstruction** — map-bounds grid, compass, landmarks, interpolated entity positions and trails, narrative tracks, heading arrows, sightline rays, live HUD clock, verbatim quote ticker with `[doc_id \| loc]` badge and verification check, animated red `CONTRADICTION DETECTED` callouts |
| 990–1139 | 33–38 s | **Forensic audit summary** — entities, events, contradictions surfaced, citation verification breakdown, `#BuiltWithSavant` |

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
  --out ../out/flight1549.mp4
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
  --verify ../examples/flight1549.verify.json --out ../out/still.png --still 620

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
    CaseExhibit.tsx           # three-act sequence (1140 frames)
    theme.ts                  # palette, fonts, event/track colours
    components/
      TitleCard.tsx           # scene 1
      Reconstruction.tsx      # scene 2 router: ForensicStage when forensic_replay exists, else the tactical map
      ForensicStage.tsx       # dual-stage close-up replay: top-down encounter + side-elevation cross-section,
                              # regional radar, live telemetry, competing-accounts card, cinema ticker
      MapPanel.tsx            # tactical map (grid, camera, landmarks, entities, tracks, sightlines)
      AuditSummary.tsx        # scene 3
      ui.tsx                  # shared panel / chip / backdrop primitives
    lib/
      types.ts                # SceneGraph + ForensicReplay + verify.json types
      forensicInterp.ts       # smooth sampling of ForensicKeyframe values (continuous + discrete)
      interpolate.ts          # ported from web/src/lib/interpolate.ts
      map.ts                  # ported from web/src/lib/map.ts
      timeline.ts             # event/track time normalisation + pose sampling
      timewarp.ts             # adaptive time compression for the playback
      format.ts               # number/time formatting
      verify.ts               # joins citations to verify.json results
```

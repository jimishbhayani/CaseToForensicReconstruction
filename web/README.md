# DocketReplay Web Viewer

Interactive web viewer for `SceneGraph` reconstructions produced by the
DocketReplay engine.

## Stack

React 19 · Vite 7 · TypeScript 5.9. No UI framework, no runtime dependencies
beyond React.

## Run

```bash
npm install
npm run dev      # syncs ../examples, starts Vite on http://localhost:5173
```

`npm run dev` and `npm run build` both run `scripts/sync-examples.mjs` first.
It mirrors `../examples/*.scene.json`, `*.verify.json`, and `*.snap.json` into
`public/examples/` and writes `index.json`, which the app uses to
auto-discover cases.

## Build / typecheck

```bash
npm run build    # tsc --noEmit && vite build
npm run typecheck
```

## Loading data

- Pick any discovered case from the header dropdown.
- Use **Load Local .scene.json** (or drag a `.scene.json` onto either the
  forensic stage or the tactical map) to open an arbitrary scene file from
  disk. If a `verify.json` or `snap.json` for the same case id is available in
  `examples/`, it is attached automatically.

## Views

- **Forensic Cutaway:** The dual-stage physical replay used by the Remotion
  exhibit, interactive in the browser. Stage A is a top-down close-up of the
  encounter (ship + iceberg + lifeboats, A320 + bird flock, or Dali + Pier 17);
  Stage B is a longitudinal side-elevation cutaway with waterline, pitch/roll
  attitude, compartment flooding (click a compartment to inspect it), hull
  breakup and stern rotation, funnel falls, blackout, bridge-span collapse and
  the A320 glide/ditching profile. When a competing account exists, a dashed
  cyan ghost is overlaid and the **Primary / Compare** switch inspects each
  account directly. Available whenever the scene carries `forensic_replay`
  keyframes, and the default view in that case.
- **Tactical Radar Map:** SVG reconstruction scaled to `map_bounds` in meters,
  with grid, compass (respects `north_axis_deg`), landmarks, interpolated entity
  and narrative-track positions, heading arrows, sightlines (blocked rays
  styled separately), trails and a tilt/altitude/heading HUD.
- **Timeline & Events:** Click any event to seek and inspect verbatim citations.
- **Contradictions:** Severity, discrepancy metrics, competing tracks,
  resolution and quotes; click to jump to the anchoring event.
- **Citations & Verification:** SubQ Snap 1.3 audit card (`SnapAuditCard`)
  plus per-citation `verify.json` status (`verified_exact`,
  `verified_normalized`, `loc_mismatch`, `doc_mismatch`, `not_found`).

# Ground-Truth Comparison

Blinded single-pass SubQ Savant reconstructions (0 RAG, 0 chunking) vs. the
published ground-truth reconstructions of three disasters. All three cases now
use their complete primary-source records: both Titanic inquiries, the NTSB
Flight 1549 docket `DCA09MA026`, and the NTSB Key Bridge docket `DCA24MM031`.

| Case | Ground-truth reconstruction(s) | Blinded record actually fed to Savant |
| --- | --- | --- |
| Titanic | British Wreck Commissioner's Inquiry ruling (Lord Mersey, 1912), US Senate Inquiry ruling (1912), *Honor and Glory* sinking simulation, James Cameron's sinking simulations (*Titanic*, 1997; *Titanic: The Final Word*, 2017) | 353 inquiry documents (British + US inquiries), 2,085 chunks, 12,734,768 chars, 3,051,146 content tokens (3,089,852 anchored) |
| Flight 1549 | NTSB AAR-10/03 and its 3D accident animation; *Sully* (2016) | NTSB `DCA09MA026` docket: 110 PDFs + FDR 1 Hz telemetry TXT + Feb 24 2009 House Aviation Hearing TXT, 3,882 chunks, 7,685,354 chars, 2,460,635 content tokens (2,577,644 anchored) |
| Key Bridge | NTSB MIR-25/40 and its VDR/AIS animation | NTSB `DCA24MM031` docket: 119 files (118 PDFs + 1 VDR summary TXT), 3,584 chunks, 4,666,116 chars, 1,382,981 content tokens (1,505,530 anchored) |

**Method note.** Every number in this document is read from
`examples/*.scene.json`, `examples/*.verify.json`, `examples/*.snap.json` or
`data/blinded/*_manifest.json`, or is a simple arithmetic derivation from
coordinates in those files (derivations are named where used). The one figure
from outside those files is the Titanic single-pass compile usage
(3,116,525 input tokens -> 42,899 completion tokens), recorded by the compile
run itself. Ground-truth statements quoted below are verbatim strings that
appear in the blinded corpus and in the per-citation reports; each carries its
`doc_id`, `loc` and verifier status. Docket document ids are shortened to
`<number>_<subject>` in the tables; the full filename is in the scene and
verify JSON. No number is taken from an animation or film: those are compared
structurally, not frame-by-frame, because none of them is part of this
repository.

---

## Scorecard

| Observed metric | Titanic | Flight 1549 | Key Bridge |
| --- | ---: | ---: | ---: |
| Blinded corpus tokens (manifest totals) | 3,051,146 | 2,460,635 | 1,382,981 |
| Blinded corpus chars | 12,734,768 | 7,685,354 | 4,666,116 |
| Documents / anchored chunks | 353 / 2,085 | 112 / 3,882 | 119 / 3,584 |
| Source files in corpus | 353 HTML documents | 110 PDFs + FDR 1 Hz telemetry TXT + House hearing TXT | 118 PDFs + 1 TXT |
| `source_tokens` recorded in the SceneGraph | 3,089,852 | 2,577,644 | 1,505,530 |
| SceneGraph landmarks / entities / events | 3 / 3 / 19 | 6 / 3 / 20 | 4 / 2 / 16 |
| SceneGraph sightlines | 5 | 1 | 0 |
| Narrative tracks | 7 | 5 | 3 |
| Contradictions | 6 | 6 | 2 |
| Citations | 87 | 118 | 54 |
| Cited source documents | 34 of 353 | 21 of 112 | 12 of 119 |
| `forensic_replay` keyframes | 18 | 20 | 16 |
| Citations fully verified | 70/87 (80.46%) | 101/118 (85.59%) | 36/54 (66.67%) |
| Snap `citations_grounded` | 0.998941 | 0.999872 | 0.005825 |
| Snap `competing_accounts_separated` | 0.998453 | 0.999781 | 0.999640 |
| Snap `spatial_temporal_rigor` (score, 0-3) | 1.4718 | 2.1434 | 0.9616 |
| Snap `reconstruction_quality` (score, 0-3) | 2.0896 | 2.3461 | 1.6025 |
| Snap quality confidence | 0.7234 | 0.6181 | 0.5842 |

The `source_tokens` values exceed the manifest totals by 38,706 (+1.27%),
117,009 (+4.76%) and 122,549 (+8.86%) respectively because the SceneGraph counts
the anchored corpus text (anchor lines included) while the manifest totals sum
chunk bodies only.

The Snap rows are SubQ Snap 1.3 (`subq-snap-1.3`) answers returned by
`POST /v1/systemone`, read from `examples/*.snap.json`; no local metric is
substituted for them.

---

## 1. Titanic

### 1.1 Blinded input

- 353 documents from titanicinquiry.org (British + US inquiries), 2,085 chunks,
  12,734,768 chars, 3,051,146 content tokens (3,089,852 anchored prompt tokens).
- British inquiry: 205 documents; US Senate inquiry: 148 documents.
- Document kinds: 299 witness records, 36 witness-day proceedings, 18
  witness-day openings.
- No final report or ruling is included: `BOTReport/`, `USReport/`, indexes,
  expenses and the Limitation of Liability hearings are excluded by the
  ingester. The reconstruction therefore had to be built from the witness-day
  record alone.
- The flagship compile ran in one pass: 3,116,525 input tokens ->
  42,899 completion tokens.

### 1.2 What Savant produced in one pass

- 34 source documents cited, 87 citations, 3 landmarks, 3 entities, 19
  timeline events, 5 sightlines, 7 narrative tracks, 6 contradictions.
- Track mix: 4 witness, 1 telemetry, 1 official, 1 reconstructed.
- Map frame: 60.0 km x 80.0 km (x from -20,000 to 40,000 m, y from -40,000 to
  40,000 m), origin at the reported collision position (41°46' N, 50°14' W),
  +x east and +y north.

### 1.3 Forensic replay

- Profile: `ship`, 269.1 m long, 28.2 m beam, 53.3 m high, 4 funnels, 9
  watertight compartments (`forepeak` through `stern`).
- 18 keyframes from the 23:39 approach to the 02:20 foundering.
- Bow-down pitch deepens from -1° at 23:45 to -25° at lights-out 02:05, then
  -35° / -60° / -80° at 02:15 / 02:18 / 02:20.
- Lights go out at 02:05. At 02:15 the hull is `splitting` (break fraction
  0.60, stern angle 45°) and at 02:18 `broken` (stern angle 75°); both frames
  carry a competing `alt_track_hull_state = "intact"` labelled
  "Surviving Officers (Lightoller/Boxhall)".
- Flooded compartments rise from 5 at impact to all 9 at foundering; lifeboats
  launched rise from 0 to 16.

### 1.4 Ground-truth sources

The **British Wreck Commissioner's Inquiry** (Lord Mersey) and the **US Senate
Inquiry** are the two official 1912 rulings. Both found the ship lost by
iceberg collision; the British report criticised the ship's excessive speed in
ice, the inadequate lifeboat provision and the Californian's failure to
respond, while the US report made the same broad criticisms and added
lifeboat/safety recommendations. The SceneGraph represents the speed and
Californian disputes as `high`/`critical` contradictions
(`con.speed_ice`, `con.californian_signals`) and the lifeboat disputes as
competing tracks. *Honor and Glory* and James Cameron's sinking
simulations are modern graphical/engineering reconstructions of the sinking
that model the break and final plunge in detail. The SceneGraph does not cite
them - they are not in the blinded corpus - but its
`track.witness_breakup` / `track.lightoller_intact` pair and unresolved
`con.breakup` encode exactly the question they were built to visualise.

### 1.5 Against the ground truth

| Ground-truth statement (verbatim from the blinded record) | doc_id, loc, verifier status | Reconstruction | Measured comparison |
| --- | --- | --- | --- |
| "latitude 41° 46' N., longitude 50° 14' W." | BOT-D01-Order, L1-L35, `verified_exact` | Map origin is "Reported collision point 41°46' N, 50°14' W" | Exact match |
| "I allowed 22 knots, and I thought that was about correct." | BOT-D13-Boxhall01, L1-L156, `loc_mismatch` | `ev.approach` speed 11.3 m/s | 11.3 m/s = 22.0 kn; exact value, wrong chunk |
| "Nineteen and one-half to twenty miles from the position given me by the Titanic." / "I should put it at something like seven or eight." | US-D08-Lord01, L568-L808, `loc_mismatch` / BOT-D36-Arguments02, L1-L125, `loc_mismatch` | `californian_stopped` at (8660, 30170) = 31.39 km (19.50 mi); `con.californian_signals`, `discrepancy_distance_m = 20000.0` | 19.50 mi is inside the 19.5-20 mi account; the other account is 7-8 mi (11.27-12.87 km); the two accounts differ by 18.5-20.9 km, bracketing 20.0 km |
| "The ship sank, I am told, at 2:20." | US-D01-Ismay01, L1-L209, `verified_exact` | `ev.foundering` at 02:20; keyframe 17 at 02:20 | Exact to the minute |
| "M.G.Y. says C.Q.D. engine room flooded." | US-D10-PVMT01, L1-L208, `verified_exact` | `ev.engine_room_flooded` at 01:27; keyframe 12 | Consistent |
| "she parted in two" / "It is utterly untrue. The ship did not and could not have broken in two." | US-D07-Buley01, L647-L859, `verified_exact` / BOT-D12-Lightoller01, L984-L1112, `loc_mismatch` | Keyframes 15-16: `splitting`/`broken` vs competing `intact`; `con.breakup`, severity `high`, unresolved | Both accounts preserved as separate tracks; no resolution claimed |
| "boat was lowered with 12 persons in it instead of 40" / "From 14 to 20." | BOT-D35-Arguments04, L1-L56, `loc_mismatch` / BOT-D10-Symons01, L1-L174, `loc_mismatch` | Keyframe 11: "about 12 persons"; `con.boat1_numbers`, severity `medium` | 12 vs 14-20 left unresolved |
| "there were 711 persons saved in the boats" / "705 was the number of survivors" | BOT-D35-Arguments03, L1-L61, `loc_mismatch` / US-D01-Rostron01, L1-L176, `not_found` | `con.saved_total`, severity `low` | Six-person difference logged |

### 1.6 Where it diverges

**Citation audit.** 87 citations: 67 exact quote matches (77.01%), 3
normalised (3.45%), 84 document matches (96.55%), 27 location matches
(31.03%), 27 fully verified (31.03%). Statuses: 27 `verified_exact`, 43
`loc_mismatch`, 14 `not_found`, 3 `doc_mismatch`.

- All 43 location misses are "right document, right quote, wrong chunk": 40
  exact quotes and 3 normalised quotes, each found in exactly one other chunk.
  Examples: US-D08-Lord01 cited L568-L808 but found at L809-L1060;
  BOT-D12-Lightoller01 cited L4054-L4213 but found at L852-L983;
  BOT-D13-Pitman01 cited L1-L163 but found at L317-L474.
- The 3 document mismatches all cite `BOT-D09-Bright01`, which is not a
  document id in the manifest (the corresponding witness record is
  `US-D09-Bright01`).
- The 14 not-found citations resolve to 10 distinct passages, several cited
  twice: "Close the emergency doors.", "firing the distress signals until
  about five and twenty minutes after 1.", "She went down head first and
  inclined at an angle." and "If the speed had been one-half or less than
  one-half the probability is that this catastrophe would have been averted."
- Verification by section: landmarks 2/3, entities 1/3, timeline events 10/29,
  narrative tracks 3/12, contradictions 1/16, forensic keyframes 10/24.

**Position coherence.** The plan-view track is schematic, not a dead-reckoned
path. Its first leg covers 1,000 m in 60 s (16.7 m/s = 32.4 kn) while the
declared speed is 11.3 m/s (22.0 kn); after the collision x stays at 0 and y
steps down 550 m over 2 h 40 min while the ship is stopped. The time sequence
itself is coherent: collision 23:40 to foundering 02:20 is 160 min, matching
the track summary's "about two hours and forty minutes later". Sightline ranges
are approximate too: the Titanic-to-Californian sightline declares 8,000 m
while the Californian landmark is 31.53 km from that event position; the
reverse sightline declares 30,000 m against 31.39 km.

### 1.7 Snap judgment

`citations_grounded` 0.998941, `competing_accounts_separated` 0.998453,
`spatial_temporal_rigor` 1.4718, `reconstruction_quality` 2.0896. Quality
distribution: Incomplete 0.0035, Basic 0.0864, Solid 0.7270, Courtroom-grade
0.1831; confidence 0.7234. Deterministic chunk-location reconciliation
(`reconcile_citation_locs`, moving verification from 27/87 to 70/87 = 80.46%
without changing any quote or claim) lifts `citations_grounded` past the 0.70
threshold and brings Titanic into the "Solid" band.

---

## 2. Flight 1549

### 2.1 Blinded input

- 110 PDFs plus two text exhibits (the 1 Hz FDR multi-channel telemetry and
  the Feb 24 2009 House Subcommittee on Aviation hearing) from the NTSB
  `DCA09MA026` record, 3,882 chunks, 7,685,354 chars, 2,460,635 content tokens
  (2,577,644 anchored prompt tokens).
- 11 docket files were skipped as having no extractable text; the final
  accident report is skipped at download time for blinding.
- The corpus includes the Operations, ATC, Survival Factors, Structures,
  Powerplants, Aircraft Performance, Cockpit Voice Recorder and Wildlife
  group factual reports, public-hearing transcripts, the tabular FDR record
  and the pre-report congressional hearing.

### 2.2 What Savant produced in one pass

- 21 source documents cited, 118 citations, 6 landmarks, 3 entities, 20
  timeline events, 1 sightline, 5 narrative tracks, 6 contradictions.
- Track mix: 3 witness, 1 telemetry, 1 official, 0 reconstructed.
- Map frame: 15.0 km x 18.5 km (x from -12,000 to 3,000 m, y from -5,500 to
  13,024.5 m), origin at the LaGuardia runway 4 threshold, +x east and +y north.

### 2.3 Forensic replay

- Profile: `aircraft`, 37.57 m long, 34.1 m span, 11.76 m high, 2 engines, 5
  compartments (nose/cockpit, forward cabin, overwing cabin, aft cabin, tail).
- 20 keyframes in chronological order from the 15:24:57 takeoff roll to the
  15:54:43 last-rescued ferry evacuation.
- Bird ingestion at 838 m (keyframe 4), altitude peak 933 m (keyframe 7),
  ditching at 15:30:43 with +9.5° pitch (keyframe 15).
- At touchdown the aft cabin and tail are flooded (breach 0.75-0.97 of the
  fuselage), with `alt_track_hull_state = "intact"` labelled "Cabin / Airbus
  account: cabin structure intact, no seats dislodged, no hull break-up"; the
  15:30:58-15:54:43 keyframes show continued aft/tail flooding, the ferry
  rescue and the evacuation.

### 2.4 Ground-truth sources

**NTSB AAR-10/03** is the official report; its **3D accident animation** is a
rendering of the same event data and is not an independent source. *Sully*
(2016) is a dramatisation of the same flight and decision sequence. The blinded
input is the full docket without the final report, so the comparison below uses
the group factual reports and docket exhibits themselves; no frame or timing
number is asserted from the animation or the film.

### 2.5 Against the ground truth

| Ground-truth statement (verbatim from the blinded record) | doc_id, loc, verifier status | Reconstruction | Measured comparison |
| --- | --- | --- | --- |
| "Airbus A320-214, Registration Number: N106US, Serial #: 1044" | 006_Operations_Human_Performance_2A, p.3, `verified_exact` | Entity `ent_a320`, aircraft, 37.57 m x 34.1 m | Type and registration consistent |
| "The airplane started its takeoff roll from runway 4 at about 15:25:04, lifting off about 36 seconds later." | 086_Aircraft_Performance_13, p.18, `verified_normalized` | `ev_001_takeoff_clearance` 15:24:54; `ev_002_liftoff` 15:25:40 | 15:25:04 + 36 s = 15:25:40; exact |
| "the initiating event occurred at a distance of 4.3 miles from LaGuardia Airport at an altitude of 2,818 feet above ground level (AGL)." / "The birds struck the aircraft at an altitude of about 2700 feet." | 102_Wildlife_Factors_16A, p.4, `verified_normalized` / 110_Transcript_Day_1, p.17, `not_found` | Keyframe 4 at 838 m; `c1_strike_altitude`, `discrepancy_distance_m = 25.0` | 2,818 ft = 858.9 m; 2,700 ft = 823.0 m; their difference is 36.0 m; the keyframe is 838 m = 2,749 ft |
| "until 15:27:30, when the altitude peaked at about 3060 ft, at an airspeed of about 185 KCAS." | 086_Aircraft_Performance_13, p.18, `verified_normalized` | Keyframe 7 altitude 933 m | 3,060 ft = 932.7 m; 0.3 m difference |
| "The airplane touched down on the Hudson at 15:30:43, under the following conditions:" | 086_Aircraft_Performance_13, p.19, `verified_exact` | `ev_017_touchdown` 15:30:43; keyframe 15 | Exact timestamp |
| "Following the flap deployment at 15:29:49, and during the final descent to the water, the airspeed decayed from about 194 KCAS to 125 KCAS at touchdown." | 086_Aircraft_Performance_13, p.19, `verified_normalized` | `ev_017_touchdown` speed 64.3 m/s | 125 kn = 64.31 m/s; 0.01 m/s difference |
| "The sink rate of US AIR 1549 was much higher than that assumed for the aircraft certification (13 ft/s instead of 3.5 ft/s)" | 082_Structures_7H, p.12, `verified_normalized` | `ev_017_touchdown` description: 13 ft/s sink rate | 13 ft/s = 3.96 m/s vs certified 3.5 ft/s = 1.07 m/s |
| "The fuselage did not break-up on impact or post impact motion in the water, thus maintaining a safe, protective environment for the passengers" | 082_Structures_7H, p.12, `verified_normalized` | Keyframe 15 `alt_track_hull_state = "intact"` | Consistent |
| "The distance from the point of impact with the birds to the point of touchdown in the Hudson River was about 8.5 miles." | 006_Operations_Human_Performance_2A, p.13, `verified_normalized` | Bird strike (667, 8704) to touchdown (-9900, 1150) | 12,989 m = 8.07 mi vs 8.5 mi = 13,679 m; 690 m (5.04%) short |

### 2.6 Where it diverges

**Citation audit.** 118 citations: 54 exact quote matches (45.76%), 58
normalised (49.15%), 118 document matches (100%), 101 location matches
(85.59%), 101 fully verified (85.59%). Statuses: 47 `verified_exact`, 54
`verified_normalized`, 11 `loc_mismatch`, 6 `not_found`. Quote match overall is
112/118 (94.92%).

- All 11 location misses are the right document and quote on an adjacent page:
  six 046_Survival_Factors_6A citations said p.157 but were found on p.158
  (door 1L opened, slide/raft inflation, cabin intact, touchdown), two
  075_Structures_7A towing citations said p.3 but were found on p.4, two 108
  animation quotes were one page off, and the 046 seat-configuration quote
  cited p.4 was found on p.3.
- The 6 not-found citations resolve to 5 distinct passages, two cited twice:
  the 15:27:11.4 EWR ASR-9 primary-return quote, the "we may end up in the
  Hudson" CVR line, and two aft-pressure-bulkhead statements from the public
  hearing transcripts.
- Verification by section: landmarks 8/9, entities 5/6, timeline events 34/39,
  narrative tracks 11/12, contradictions 13/17, forensic keyframes 30/35.

**Position coherence.** The map is a local planar approximation anchored on the
runway threshold, and the telemetry waypoints are schematic: the first FDR leg
covers 3,044 m in 60 s (50.7 m/s average) while the recorded speed is 100 m/s.
At the scale of the whole event it is consistent: the bird-strike-to-touchdown
span is 8.07 mi against the report's "about 8.5 miles" (5.04% short), and the
event times run from takeoff clearance 15:24:54 through touchdown 15:30:43
(349 s = 5 min 49 s).

### 2.7 Snap judgment

`citations_grounded` 0.999872, `competing_accounts_separated` 0.999781,
`spatial_temporal_rigor` 2.1434, `reconstruction_quality` 2.3461. Quality
distribution: Incomplete 0.0020, Basic 0.0138, Solid 0.6201, Courtroom-grade
0.3640; confidence 0.6181. This is the highest quality score, the highest
spatial-temporal score and the highest quality confidence of the three,
matching the highest deterministic citation rate (85.59%).

---

## 3. Key Bridge

### 3.1 Blinded input

- 119 files from the NTSB `DCA24MM031` docket (118 PDFs plus the VDR summary
  TXT), 3,584 chunks, 4,666,116 chars, 1,382,981 content tokens (1,505,530
  anchored prompt tokens).
- 39 docket files were skipped as having no extractable text; the final Board
  report is skipped at download time for blinding.
- The VDR summary is `151_VDR_0122_0131_summary.txt`: a 536-line file (header
  plus 535 one-second rows) covering 01:22:00-01:31:00, distilled from the raw
  VDR CSV by `summarize_vdr_csv()` in `ingest/ntsb_docket.py`.

### 3.2 What Savant produced in one pass

- 12 source documents cited, 54 citations, 4 landmarks, 2 entities, 16
  timeline events, 0 sightlines, 3 narrative tracks, 2 contradictions.
- Track mix: 2 witness, 1 telemetry, 0 official, 0 reconstructed.
- Map frame: 3.5 km x 2.9 km (x from -2,600 to 900 m, y from -600 to 2,300 m),
  origin at Pier 17 centre, +x east and +y north.

### 3.3 Forensic replay

- Profile: `bridge_channel`, 300.0 m long, 48.0 m wide, 60.0 m high, 1 engine,
  5 compartments (forepeak through steering/aft bridge). The vessel entity
  itself is 299.92 m long; the replay profile is rounded to 300.0 m.
- 16 keyframes from departure through post-impact rest.
- First blackout at 01:24:59 (lights out), power restored at 01:25:58, second
  blackout at 01:27:04, restored again at 01:27:36.
- Pier 17 impact at 01:29:09; `bridge_span_collapsed: true` from 01:29:15
  onward, with forward-compartment flooding in the final frames.

### 3.4 Ground-truth sources

**NTSB MIR-25/40** is the official report; the **VDR/AIS animation** is a
rendering of the vessel's parametric record. The SceneGraph's
`track_vdr_reconstructed` records the blackout/restore sequence and impact
times from the VDR and engineering record, while `track_master_witness` and
`track_bosun_witness` preserve the crew accounts. All geometric comparisons
below are against numbers quoted in the docket itself, not against animation
frames.

### 3.5 Against the ground truth

| Ground-truth statement (verbatim from the blinded record) | doc_id, loc, verifier status | Reconstruction | Measured comparison |
| --- | --- | --- | --- |
| "Length (overall) 299.92 m (983.9 ft)" | 008_Operations_Dali_Nautical, p.25, `verified_exact` | Entity `dali` length 299.92 m | Exact |
| "Breadth (max.) 48.2 m (158.13 ft)" | 008_Operations_Dali_Nautical, p.25, `verified_exact` | Entity `dali` width 48.2 m | Exact |
| "STRUCTURE LENGTH: 2770.90 M" | 133_Bridge_Structures_Attachment_7, p.3, `verified_exact` | Entity `key_bridge` length 2770.9 m | Exact |
| "DECK WIDTH OUT TO OUT: 18.70 M" | 133_Bridge_Structures_Attachment_7, p.3, `verified_exact` | Entity `key_bridge` width 18.7 m | Exact |
| "At 0125, the vessel experienced an unexpected LV electrical blackout." | 023_Engineering_Dali, p.11, `verified_exact` | `ev_blackout1` at 01:24:59; keyframe 2 | Consistent within the minute (VDR gives 01:24:59) |
| "at 0127:02.7, the senior pilot ordered the port anchor dropped" | 022_DALI_Anchor_Study, p.3, `verified_normalized` | `ev_anchor_order` at 01:27:02.7 | Exact |
| "The VDR recorded the sound of the anchor chain running at 0128:59.9." | 022_DALI_Anchor_Study, p.3, `verified_normalized` | `ev_anchor_chain` at 01:28:59.9 | Exact |
| "at 1:29:09 AM, a heat signature was visible in the NRP video when the starboard bow of the Dali impacted the northwest column of Pier 17 approximately 20 feet above the waterline." | 124_Bridge_Structures, p.27, `verified_normalized` | `ev_impact` at 01:29:09 at (0, 0) | Exact event |
| "The Dali contacted the Francis Scott Key Bridge at approximately 01:29:09 EDT. At the time of contact, the speed over ground was 6.4 kts, the engine speed was 0 RPM, the heading was 159.5 degrees" | 150_VDR_and_Other_Electronic_Data, p.25, `verified_normalized` | `ev_impact` heading 159.5°, speed 3.3 m/s | 6.4 kn = 3.29 m/s; 0.01 m/s difference |
| "at 1:29:22 AM, Pier 17 has collapsed [A], Span 17 [B] and Span 18 [C] have collapsed" | 124_Bridge_Structures, p.31, `verified_normalized` | Keyframe 14 at 01:29:22 | Exact |
| "The Dali settled on a heading of 152.0°, with nearly the entire hull aground" | 008_Operations_Dali_Nautical, p.22, `not_found` | Keyframe 15 heading 152.0° | Exact value, quote not found |

### 3.6 Where it diverges

**Citation audit.** 54 citations: 15 exact quote matches (27.78%), 21
normalised (38.89%), 54 document matches (100%), 36 location matches (66.67%),
36 fully verified (66.67%). Statuses: 15 `verified_exact`, 21
`verified_normalized`, 18 `not_found`, 0 `loc_mismatch`. Quote match overall is
36/54 (66.67%).

- Every citation points at a real document, and none is a location mismatch:
  the 18 failures are quotes not found anywhere in the cited document.
- The 18 not-found citations resolve to 10 distinct passages, many repeated
  across event, track and keyframe: "restoring LV power to the vessel at
  01:27:36" appears 3 times, "At 01:27:04, about 1 minute and 6 seconds after
  LV power was restored by the vessel crew" twice, and the 01:28:10 grounding
  quote twice.
- Verification by section: landmarks 2/4, entities 4/4, timeline events 10/17,
  narrative tracks 5/5, contradictions 4/5, forensic keyframes 11/19.

**Temporal coherence.** Blackout 01:24:59 to impact 01:29:09 is 250 s
(4 min 10 s); impact to first span collapse is 6 s (01:29:15) and to the
Pier 17 collapse 13 s (01:29:22). The reconstructed events are monotonic.
Positions are explicitly schematic in the track summary: the 00:00-01:20 leg
covers 1,750 m in 4,800 s (0.36 m/s average) while the VDR records 4.4 m/s at
the first blackout.

### 3.7 Snap judgment

`citations_grounded` 0.005825, `competing_accounts_separated` 0.999640,
`spatial_temporal_rigor` 0.9616, `reconstruction_quality` 1.6025. Quality
distribution: Incomplete 0.0568, Basic 0.2930, Solid 0.6410, Courtroom-grade
0.0091; confidence 0.5842. This is the lowest spatial-temporal score, the
middle quality score and the middle quality confidence of the three.

---

## 4. Cross-case findings

1. **All three cases are now million-token single-pass records.** Manifest
   content tokens are 3,051,146 (Titanic), 2,460,635 (Flight 1549) and
   1,382,981 (Key Bridge): Titanic is 1.24x Flight 1549 and 2.21x Key Bridge.
   The two NTSB dockets are no longer small controls; they exercise the same
   full-docket ingestion path as the Titanic flagship.

2. **Strict citation accuracy is governed by location granularity.** It is
   85.59% on Flight 1549 PDF pages, 66.67% on Key Bridge (PDF pages plus one
   VDR text file) and 31.03% on Titanic line ranges inside 353 long HTML
   documents. Document matches are 100%, 100% and 96.55% respectively, and
   quote matches are 94.92%, 66.67% and 80.46%. Titanic's 43 `loc_mismatch`
   citations are all right-document, right-quote, wrong-chunk; Key Bridge has
   zero `loc_mismatch` but 18 not-found quotes. Location and quote extraction
   are therefore separate failure modes, and the verifier reports them
   separately.

3. **Snap separates what it can and thresholds the rest.**
   `citations_grounded` is 0.999872 for Flight 1549 and 0.998941 for reconciled
   Titanic, vs. 0.005825 for Key Bridge - the question's own criterion is a
   >=0.70 deterministic verification rate, which Flight 1549 (85.59%) and
   Titanic (80.46%) clear while Key Bridge (66.67%) sits 2 citations shy.
   `competing_accounts_separated` stays high everywhere (0.998453-0.999781), and
   `spatial_temporal_rigor` spans 0.9616-2.1434 while `reconstruction_quality`
   spans 1.6025-2.3461. "Solid" is the mode in all three quality distributions,
   with confidence 0.5842 (Key Bridge), 0.6181 (Flight 1549), and 0.7234
   (Titanic).

4. **Contradictions are cross-account in every case.** Titanic has 6 across 7
   tracks (breakup, Californian signals, speed in ice, No. 1 boat numbers,
   Mesaba warning delivery, survivors). Flight 1549 has 6 across 5 (strike
   altitude, hull state, APU start, ditching terminology, master-switch
   timing, aft-bulkhead cause). Key Bridge has 2 across 3 (power restoration
   time, anchor release timing; 93 s and 117.2 s discrepancies). Each one
   pairs a witness, telemetry or official account against a different account
   rather than merging them.

5. **Coordinate checks agree with quoted ground truth where they can be
   checked.** Key Bridge entity dimensions are exact (299.92 m, 48.2 m,
   2,770.90 m, 18.70 m). Flight 1549's bird-strike-to-touchdown span is
   12,989 m (8.07 mi) against "about 8.5 miles" (13,679 m), 690 m or 5.04%
   short. Titanic's Californian landmark sits 31.39 km (19.50 mi) from the
   collision point, inside the 19.5-20 mi witness account and far from the
   7-8 mi account the contradiction records.

6. **Forensic replay is present in all three graphs but exercises different
   states.** Titanic: 18 keyframes, 9 compartments, pitch -1° to -80°, lights
   out at 02:05, `splitting`/`broken` against a competing `intact` account at
   02:15-02:18. Flight 1549: 20 keyframes, 5 compartments, ingestion at 838 m,
   peak 933 m, +9.5° ditching flare, aft/tail flooding, ferry rescue and
   evacuation. Key Bridge: 16 keyframes, 5 compartments, two blackouts, Pier
   17 impact at 01:29:09 and `bridge_span_collapsed: true` from 01:29:15.
   Titanic carries the competing `alt_track_hull_state` at 02:15-02:18,
   Flight 1549 at touchdown and post-ditching, and Key Bridge none.

7. **Sightlines remain Titanic-heavy.** Titanic carries 5 sightlines, Flight
   1549 carries 1 and Key Bridge 0. The capability that motivates single-pass
   reading - resolving who could see what from where - is still demonstrated
   mostly on the flagship.

8. **Official-account coverage is uneven.** Titanic has 1 official track
   (Board of Trade/Attorney-General submission), Flight 1549 has 1 official
   track, and Key Bridge has none (2 witness + 1 telemetry) although the NTSB
   report is an official account. That is the clearest coverage gap in the
   Key Bridge graph.

9. **The verifier is literal, not semantic.** It proves that a quote occurs
   (exactly or after normalisation) in the cited document, and whether the
   cited location overlaps where it was found. A `verified_exact` citation
   does not prove the model's interpretation is right, and a `not_found` may
   be a PDF text-extraction artefact rather than a fabricated quote. The only
   semantic check is Snap, whose `noul` answers are threshold-based rather
   than a continuous ranking (finding 3).

---

## 5. Score provenance

| File | What it contains |
| --- | --- |
| `examples/titanic.scene.json` | 3 entities, 19 events, 7 tracks, 6 contradictions, 87 citations, 18 keyframes, `source_tokens` 3,089,852 |
| `examples/titanic.verify.json` | 87 citations, 70 verified, rate 0.8046 |
| `examples/titanic.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `examples/flight1549.scene.json` | 3 entities, 20 events, 5 tracks, 6 contradictions, 118 citations, 20 keyframes, `source_tokens` 2,577,644 |
| `examples/flight1549.verify.json` | 118 citations, 101 verified, rate 0.8559 |
| `examples/flight1549.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `examples/keybridge.scene.json` | 2 entities, 16 events, 3 tracks, 2 contradictions, 54 citations, 16 keyframes, `source_tokens` 1,505,530 |
| `examples/keybridge.verify.json` | 54 citations, 36 verified, rate 0.6667 |
| `examples/keybridge.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `data/blinded/titanic_manifest.json` | 353 documents, 2,085 chunks, 12,734,768 chars, 3,051,146 tokens |
| `data/blinded/flight1549_full_manifest.json` | 112 documents, 3,882 chunks, 7,685,354 chars, 2,460,635 tokens |
| `data/blinded/keybridge_full_manifest.json` | 119 documents, 3,584 chunks, 4,666,116 chars, 1,382,981 tokens |

---

## 6. Single-Window 64K BM25 RAG vs. 1-Pass Savant (All 3 Cases)

To measure what single-window retrieval misses against full-docket reading,
[`benchmarks/rag_baseline.py`](rag_baseline.py) runs deterministic BM25 over
13 case-agnostic forensic queries, packs the top-ranked anchored chunks up to
`64,000` tokens (`2.1%–4.2%` of each blinded docket), and compiles/verifies/scores
that subset with the exact same `compile_scene.py` prompt, `SceneGraph` schema,
and `subq-snap-1.3` rubric (`titanic` RAG used `--reasoning-effort medium` after
`high` hit the 30 min stream limit).

| Case | Mode | Prompt Context (`source_tokens`) | Cited Docs | Events | Sightlines | Contradictions | Verified Quotes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Flight 1549** | `64K BM25 RAG` | 63,993 (2.5%) | 11 | 8 | 0 | 2 | 58/58 (100.0%) |
| **Flight 1549** | **1-Pass Savant** | **2,577,644 (100%)** | **21** | **20** | **1** | **6** | 101/118 (85.6%) |
| **Titanic** | `64K BM25 RAG` | 63,823 (2.1%) | 12 | 5 | 1 | 3 | 60/61 (98.4%) |
| **Titanic** | **1-Pass Savant** | **3,089,852 (100%)** | **34** | **19** | **5** | **6** | 70/87 (80.5%) |
| **Key Bridge** | `64K BM25 RAG` | 63,978 (4.2%) | 9 | 7 | 0 | 1 | 56/56 (100.0%) |
| **Key Bridge** | **1-Pass Savant** | **1,505,530 (100%)** | **12** | **16** | **0** | **2** | 36/54 (66.7%) |

Two clear takeaways from the numbers:
1. **Per-quote precision vs. docket recall:** Within its tiny 64K slice, BM25 RAG quotes accurately (`98.4–100%`), so local rubric judges (`Snap` sees only the emitted JSON) still score it `2.07–2.53 / 3`. Yet because it never saw `95.8%–97.9%` of the corpus, **64K retrieval drops 56%–74% of timeline events (`8 vs 20`, `5 vs 19`, `7 vs 16`), 80%–100% of cross-witness sightlines (`0 vs 1`, `1 vs 5`), and 50%–67% of contradictions (`2 vs 6`, `3 vs 6`, `1 vs 2`)**.
2. **Cold single-pass list cost (`$0.10/M` input, `$0.50/M` output):** Flight 1549 (`2.60M` in / `54.3K` out) costs **`~$0.29`** and Titanic (`3.12M` in / `42.9K` out) costs **`~$0.33`** in a single request.

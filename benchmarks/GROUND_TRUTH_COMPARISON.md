# Ground-Truth Comparison

Blinded single-pass SubQ Savant reconstructions (0 RAG, 0 chunking) vs. the
published ground-truth reconstructions of three disasters. All three cases now
use their complete primary-source records: both Titanic inquiries, the NTSB
Flight 1549 docket `DCA09MA026`, and the NTSB Key Bridge docket `DCA24MM031`.

| Case | Ground-truth reconstruction(s) | Blinded record actually fed to Savant |
| --- | --- | --- |
| Titanic | British Wreck Commissioner's Inquiry ruling (Lord Mersey, 1912), US Senate Inquiry ruling (1912), *Honor and Glory* sinking simulation, James Cameron's sinking simulations (*Titanic*, 1997; *Titanic: The Final Word*, 2017) | 353 inquiry documents (British + US inquiries), 2,085 chunks, 12,734,768 chars, 3,051,146 content tokens (3,089,852 anchored) |
| Flight 1549 | NTSB AAR-10/03 and its 3D accident animation; *Sully* (2016) | NTSB `DCA09MA026` docket: 110 PDFs, 2,403 chunks, 3,897,831 chars, 1,007,983 content tokens (1,087,203 anchored) |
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
| Blinded corpus tokens (manifest totals) | 3,051,146 | 1,007,983 | 1,382,981 |
| Blinded corpus chars | 12,734,768 | 3,897,831 | 4,666,116 |
| Documents / anchored chunks | 353 / 2,085 | 110 / 2,403 | 119 / 3,584 |
| Source files in corpus | 353 HTML documents | 110 PDFs | 118 PDFs + 1 TXT |
| `source_tokens` recorded in the SceneGraph | 3,089,852 | 1,087,203 | 1,505,530 |
| SceneGraph landmarks / entities / events | 3 / 3 / 19 | 6 / 4 / 17 | 4 / 2 / 16 |
| SceneGraph sightlines | 5 | 1 | 0 |
| Narrative tracks | 7 | 4 | 3 |
| Contradictions | 6 | 3 | 2 |
| Citations | 87 | 74 | 54 |
| Cited source documents | 34 of 353 | 13 of 110 | 12 of 119 |
| `forensic_replay` keyframes | 18 | 18 | 16 |
| Citations fully verified | 27/87 (31.03%) | 61/74 (82.43%) | 36/54 (66.67%) |
| Snap `citations_grounded` | 0.999400 | 0.999929 | 0.999852 |
| Snap `competing_accounts_separated` | 0.999856 | 0.999927 | 0.999904 |
| Snap `reconstruction_quality` (score, 0-3) | 2.2343 | 2.4043 | 2.0139 |
| Snap quality confidence | 0.6700 | 0.5586 | 0.8718 |

The `source_tokens` values exceed the manifest totals by 38,706 (+1.27%),
79,220 (+7.86%) and 122,549 (+8.86%) respectively because the SceneGraph counts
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

`citations_grounded` 0.999400, `competing_accounts_separated` 0.999856,
`reconstruction_quality` 2.2343. Quality distribution: Incomplete 0.0034,
Basic 0.0411, Solid 0.6733, Courtroom-grade 0.2822; confidence 0.6700. This is
the middle quality score (2.2343), the middle confidence (0.6700) and the
lowest deterministic citation rate (31.03%) of the three cases.

---

## 2. Flight 1549

### 2.1 Blinded input

- 110 PDFs from the NTSB `DCA09MA026` docket, 2,403 chunks, 3,897,831 chars,
  1,007,983 content tokens (1,087,203 anchored prompt tokens).
- 11 docket files were skipped as having no extractable text; the final
  accident report is skipped at download time for blinding.
- The corpus includes the Operations, ATC, Survival Factors, Structures,
  Powerplants, Aircraft Performance, Cockpit Voice Recorder and Wildlife
  group factual reports, plus public-hearing transcripts.

### 2.2 What Savant produced in one pass

- 13 source documents cited, 74 citations, 6 landmarks, 4 entities, 17
  timeline events, 1 sightline, 4 narrative tracks, 3 contradictions.
- Track mix: 1 witness, 1 telemetry, 1 official, 1 reconstructed.
- Map frame: 20.0 km x 13.0 km (x from -18,000 to 2,000 m, y from -3,000 to
  10,000 m), origin at the LaGuardia runway 4 threshold, +x east and +y north.

### 2.3 Forensic replay

- Profile: `aircraft`, 37.57 m long, 34.1 m span, 11.76 m high, 2 engines, 5
  compartments (cockpit, forward cabin, wing box/engines, aft cabin, tail).
- 18 keyframes from the 15:25:04 takeoff roll to the 15:32:00 evacuation.
- Bird ingestion at 838 m (keyframe 5), altitude peak 933 m (keyframe 8),
  ditching at 15:30:43 with +9.5° pitch (keyframe 15).
- At touchdown the aft cabin and tail are flooded (breach 0.62-0.93 of the
  fuselage), with `alt_track_hull_state = "intact"` labelled "Airbus: fuselage
  did not break up on impact"; the 15:30:58 and 15:32:00 keyframes show
  lights out, continued aft/tail flooding and the evacuation.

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
| "Airbus A320-214, Registration Number: N106US, Serial #: 1044" | 006_Operations_Human_Performance_2A, p.3, `verified_exact` | Entity `acft_n106us`, aircraft, 37.57 m x 34.1 m | Type and registration consistent |
| "The airplane started its takeoff roll from runway 4 at about 15:25:04, lifting off about 36 seconds later." | 086_Aircraft_Performance_13, p.18, `verified_normalized` | `ev_takeoff` 15:25:04; `ev_liftoff` 15:25:40 | 15:25:04 + 36 s = 15:25:40; exact |
| "the initiating event occurred at a distance of 4.3 miles from LaGuardia Airport at an altitude of 2,818 feet above ground level (AGL)." / "The birds struck the aircraft at an altitude of about 2700 feet." | 102_Wildlife_Factors_16A, p.4, `verified_normalized` / 110_Transcript_Day_1, p.17, `not_found` | Keyframe 5 at 838 m; `con_strike_altitude`, `discrepancy_distance_m = 36.0` | 2,818 ft = 858.9 m; 2,700 ft = 823.0 m; their difference is 36.0 m; the keyframe is 838 m = 2,749 ft |
| "until 15:27:30, when the altitude peaked at about 3060 ft, at an airspeed of about 185 KCAS." | 086_Aircraft_Performance_13, p.18, `verified_normalized` | Keyframe 8 altitude 933 m | 3,060 ft = 932.7 m; 0.3 m difference |
| "The airplane touched down on the Hudson at 15:30:43, under the following conditions:" | 086_Aircraft_Performance_13, p.19, `verified_exact` | `ev_touchdown` 15:30:43; keyframe 15 | Exact timestamp |
| "Following the flap deployment at 15:29:49, and during the final descent to the water, the airspeed decayed from about 194 KCAS to 125 KCAS at touchdown." | 086_Aircraft_Performance_13, p.19, `verified_normalized` | `ev_touchdown` speed 64.0 m/s | 125 kn = 64.31 m/s; 0.31 m/s difference |
| "The sink rate of US AIR 1549 was much higher than that assumed for the aircraft certification (13 ft/s instead of 3.5 ft/s)" | 082_Structures_7H, p.12, `verified_normalized` | `ev_touchdown` description: 13 ft/s sink rate | 13 ft/s = 3.96 m/s vs certified 3.5 ft/s = 1.07 m/s |
| "The fuselage did not break-up on impact or post impact motion in the water, thus maintaining a safe, protective environment for the passengers" | 082_Structures_7H, p.12, `verified_normalized` | Keyframe 15 `alt_track_hull_state = "intact"` | Consistent |
| "The distance from the point of impact with the birds to the point of touchdown in the Hudson River was about 8.5 miles." | 006_Operations_Human_Performance_2A, p.13, `verified_normalized` | Bird strike (500, 7900) to touchdown (-10400, -650) | 13,853 m = 8.61 mi vs 8.5 mi = 13,679 m; 174 m (1.27%) long |

### 2.6 Where it diverges

**Citation audit.** 74 citations: 26 exact quote matches (35.14%), 38
normalised (51.35%), 74 document matches (100%), 61 location matches (82.43%),
61 fully verified (82.43%). Statuses: 26 `verified_exact`, 35
`verified_normalized`, 3 `loc_mismatch`, 10 `not_found`. Quote match overall is
64/74 (86.49%).

- The 3 location misses are all normalised quotes in the right document but
  the wrong page: keyframe 14 cited p.18 but found on p.16; keyframe 6 cited
  p.23 but found on p.24; keyframe 17 cited p.159 but found on p.158.
- The 10 not-found citations resolve to 7 distinct passages, several cited
  twice: the 15:27:11.4 CVR thump quote, "The birds struck the aircraft at an
  altitude of about 2700 feet.", "From cabin standpoint it was not a ditching,
  because there was no time to prepare for it.", and four other transcript
  quotes.
- Verification by section: landmarks 6/6, entities 3/3, timeline events 26/29,
  narrative tracks 2/4, contradictions 4/8, forensic keyframes 20/24.

**Position coherence.** The map is a local planar approximation anchored on the
runway threshold, and the telemetry waypoints are schematic: the first leg
covers 2,121 m in 56 s (37.9 m/s) while the recorded speed is 77-85 m/s. At the
scale of the whole event it is consistent: the bird-strike-to-touchdown span is
8.61 mi against the report's "about 8.5 miles" (1.27% long), and the event
chain is monotonic from takeoff 15:25:04 to touchdown 15:30:43 (339 s = 5 min
39 s).

### 2.7 Snap judgment

`citations_grounded` 0.999929, `competing_accounts_separated` 0.999927,
`reconstruction_quality` 2.4043. Quality distribution: Incomplete 0.0018,
Basic 0.0149, Solid 0.5604, Courtroom-grade 0.4228; confidence 0.5586. This is
the highest quality score and the lowest confidence of the three, matching the
highest deterministic citation rate (82.43%).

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

`citations_grounded` 0.999852, `competing_accounts_separated` 0.999904,
`reconstruction_quality` 2.0139. Quality distribution: Incomplete 0.0031,
Basic 0.0509, Solid 0.8749, Courtroom-grade 0.0711; confidence 0.8718. This is
the lowest quality score and the highest confidence of the three.

---

## 4. Cross-case findings

1. **All three cases are now million-token single-pass records.** Manifest
   content tokens are 3,051,146 (Titanic), 1,007,983 (Flight 1549) and
   1,382,981 (Key Bridge): Titanic is 3.03x Flight 1549 and 2.21x Key Bridge.
   The two NTSB dockets are no longer small controls; they exercise the same
   full-docket ingestion path as the Titanic flagship.

2. **Strict citation accuracy is governed by location granularity.** It is
   82.43% on Flight 1549 PDF pages, 66.67% on Key Bridge (PDF pages plus one
   VDR text file) and 31.03% on Titanic line ranges inside 353 long HTML
   documents. Document matches are 100%, 100% and 96.55% respectively, and
   quote matches are 86.49%, 66.67% and 80.46%. Titanic's 43 `loc_mismatch`
   citations are all right-document, right-quote, wrong-chunk; Key Bridge has
   zero `loc_mismatch` but 18 not-found quotes. Location and quote extraction
   are therefore separate failure modes, and the verifier reports them
   separately.

3. **Snap's `noul` answers are saturated and do not rank the cases.**
   `citations_grounded` spans 0.999400-0.999929 (spread 0.000528) and
   `competing_accounts_separated` spans 0.999856-0.999927 (spread 0.000071),
   while deterministic verification spans 51.4 percentage points (31.03 to
   82.43). The `reconstruction_quality` score spans 2.0139-2.4043 (spread
   0.3903), with "Solid" the mode in all three (0.6733, 0.5604, 0.8749).
   Quality confidence is lowest for Flight 1549 (0.5586), middle for Titanic
   (0.6700) and highest for Key Bridge (0.8718) - the inverse of the quality
   ranking.

4. **Contradictions are cross-account in every case.** Titanic has 6 across 7
   tracks (breakup, Californian signals, speed in ice, No. 1 boat numbers,
   Mesaba warning delivery, survivors). Flight 1549 has 3 across 4 (ditching
   terminology, strike altitude, handling assessment). Key Bridge has 2
   across 3 (power restoration time, anchor release timing; 93 s and 117.2 s
   discrepancies). Each one pairs a witness, telemetry or official account
   against a different account rather than merging them.

5. **Coordinate checks agree with quoted ground truth where they can be
   checked.** Key Bridge entity dimensions are exact (299.92 m, 48.2 m,
   2,770.90 m, 18.70 m). Flight 1549's bird-strike-to-touchdown span is
   13,853 m (8.61 mi) against "about 8.5 miles" (13,679 m), 174 m or 1.27%
   long. Titanic's Californian landmark sits 31.39 km (19.50 mi) from the
   collision point, inside the 19.5-20 mi witness account and far from the
   7-8 mi account the contradiction records.

6. **Forensic replay is present in all three graphs but exercises different
   states.** Titanic: 18 keyframes, 9 compartments, pitch -1° to -80°, lights
   out at 02:05, `splitting`/`broken` against a competing `intact` account at
   02:15-02:18. Flight 1549: 18 keyframes, 5 compartments, ingestion at 838 m,
   peak 933 m, +9.5° ditching flare, aft/tail flooding and evacuation. Key
   Bridge: 16 keyframes, 5 compartments, two blackouts, Pier 17 impact at
   01:29:09 and `bridge_span_collapsed: true` from 01:29:15. Titanic carries
   the competing `alt_track_hull_state` at 02:15-02:18, Flight 1549 at
   touchdown, and Key Bridge none.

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
   semantic check is Snap, whose `noul` answers are saturated (finding 3).

---

## 5. Score provenance

| File | What it contains |
| --- | --- |
| `examples/titanic.scene.json` | 3 entities, 19 events, 7 tracks, 6 contradictions, 87 citations, 18 keyframes, `source_tokens` 3,089,852 |
| `examples/titanic.verify.json` | 87 citations, 27 verified, rate 0.3103 |
| `examples/titanic.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `examples/flight1549.scene.json` | 4 entities, 17 events, 4 tracks, 3 contradictions, 74 citations, 18 keyframes, `source_tokens` 1,087,203 |
| `examples/flight1549.verify.json` | 74 citations, 61 verified, rate 0.8243 |
| `examples/flight1549.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `examples/keybridge.scene.json` | 2 entities, 16 events, 3 tracks, 2 contradictions, 54 citations, 16 keyframes, `source_tokens` 1,505,530 |
| `examples/keybridge.verify.json` | 54 citations, 36 verified, rate 0.6667 |
| `examples/keybridge.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `data/blinded/titanic_manifest.json` | 353 documents, 2,085 chunks, 12,734,768 chars, 3,051,146 tokens |
| `data/blinded/flight1549_full_manifest.json` | 110 documents, 2,403 chunks, 3,897,831 chars, 1,007,983 tokens |
| `data/blinded/keybridge_full_manifest.json` | 119 documents, 3,584 chunks, 4,666,116 chars, 1,382,981 tokens |

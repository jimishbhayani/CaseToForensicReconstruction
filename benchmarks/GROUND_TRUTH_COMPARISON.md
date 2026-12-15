# Ground-Truth Comparison

Blinded single-pass SubQ Savant reconstructions vs. the published ground-truth
reconstructions of three disasters.

| Case | Ground-truth reconstruction(s) | Blinded record actually fed to Savant |
| --- | --- | --- |
| Titanic | British Wreck Commissioner's Inquiry ruling (Lord Mersey, 1912), US Senate Inquiry ruling (1912), *Honor and Glory* sinking simulation, James Cameron's sinking simulations (*Titanic*, 1997; *Titanic: The Final Word*, 2017) | 353 witness-day documents (British + US inquiries), 2,085 chunks, 12,734,768 chars, 3,051,146 tokens |
| Flight 1549 | NTSB AAR-10/03 and its 3D accident animation; *Sully* (2016) | NTSB AAR-10/03 Factual Information + Appendixes, 143 chunks, 256,395 chars, 60,562 tokens |
| Key Bridge | NTSB MIR-25/40 and its VDR/AIS animation | NTSB MIR-25/40 Factual Information + Appendixes, 159 chunks, 282,644 chars, 64,533 tokens |

**Method note.** Every number in this document is read from
`examples/*.scene.json`, `examples/*.verify.json`, `examples/*.snap.json` or
`data/blinded/*_manifest.json`, or is a simple arithmetic derivation from
coordinates in those files (derivations are named where used). Ground-truth
statements quoted below are verbatim strings that appear in the blinded corpus
and in the per-citation reports; each carries its `doc_id`, `loc` and verifier
status. No number is taken from an animation or film: those are compared
structurally, not frame-by-frame, because none of them is part of this
repository.

---

## Scorecard

| Observed metric | Titanic | Flight 1549 | Key Bridge |
| --- | ---: | ---: | ---: |
| Blinded corpus tokens (manifest totals) | 3,051,146 | 60,562 | 64,533 |
| Blinded corpus chars | 12,734,768 | 256,395 | 282,644 |
| Documents / anchored chunks | 353 / 2,085 | 1 / 143 | 1 / 159 |
| Source pages kept | 353 HTML documents | 143 of 213 PDF pages | 159 of 259 PDF pages |
| `source_tokens` recorded in the SceneGraph | 3,089,852 | 63,279 | 67,553 |
| SceneGraph landmarks / entities / events | 6 / 4 / 16 | 9 / 4 / 13 | 6 / 2 / 13 |
| SceneGraph sightlines | 5 | 0 | 0 |
| Narrative tracks | 12 | 4 | 3 |
| Contradictions | 6 | 3 | 2 |
| Citations | 55 | 45 | 40 |
| Citations fully verified | 34 / 55 (61.82%) | 44 / 45 (97.78%) | 36 / 40 (90.00%) |
| Snap `citations_grounded` (noul) | 0.999657 | 0.999925 | 0.999878 |
| Snap `competing_accounts_separated` (noul) | 0.999834 | 0.999894 | 0.999889 |
| Snap `reconstruction_quality` (score, 0-3) | 2.2015 | 2.0982 | 2.1303 |
| Snap quality confidence | 0.7024 | 0.8182 | 0.7920 |

The `source_tokens` values exceed the manifest totals by 38,706 (+1.27%),
2,717 (+4.49%) and 3,020 (+4.68%) respectively because the SceneGraph counts
the anchored corpus text (anchor lines included) while the manifest totals sum
chunk bodies only.

---

## 1. Titanic

### 1.1 Blinded input

- 353 documents, 2,085 chunks, 12,734,768 chars, 3,051,146 tokens.
- British inquiry: 205 documents; US Senate inquiry: 148 documents.
- Document kinds: 299 witness records, 36 witness-day proceedings, 18
  witness-day openings.
- No final report or ruling is included: `BOTReport/`, `USReport/`, indexes,
  expenses and the Limitation of Liability hearings are excluded by the
  ingester. The reconstruction therefore had to be built from testimony alone.

### 1.2 What Savant produced in one pass

- 28 source documents cited, 55 citations, 6 landmarks, 4 entities, 16
  timeline events, 5 sightlines, 12 narrative tracks, 6 contradictions.
- Track mix: 8 witness, 1 telemetry, 3 reconstructed, 0 official.
- Map frame: 680.05 km × 290.00 km, origin at the reported collision position
  (41°46' N, 50°14' W), +x east and +y north.

### 1.3 Ground-truth sources

The **British Wreck Commissioner's Inquiry** (Lord Mersey) and the **US Senate
Inquiry** are the two official 1912 rulings. Both found the ship lost by
iceberg collision; the British report criticised the ship's excessive speed in
ice, the inadequate lifeboat provision and the Californian's failure to
respond, while the US report made the same broad criticisms and added
lifeboat/safety recommendations. The SceneGraph represents the speed and
Californian disputes as `high`-severity contradictions (`C4.speed-in-ice`,
`C2.californian-distance`, `C3.rocket-meaning`) and the lifeboat disputes as
witness-vs-witness tracks. *Honor and Glory* and James Cameron's sinking
simulations are modern graphical/engineering reconstructions of the sinking
that model the break and final plunge in detail. The SceneGraph does not cite
them - they are not in the blinded corpus - but its
`track.breakup.witness` / `track.intact.officers` pair and unresolved
`C1.breakup` encode exactly the question they were built to visualise.

### 1.4 Against the ground truth

| Ground-truth statement (verbatim from the blinded record) | doc_id, loc, verifier status | Reconstruction | Measured comparison |
| --- | --- | --- | --- |
| "in or near latitude 41° 46' N., longitude 50° 14' W." | BOT-D01-Order, L1-L35, `verified_exact` | Map origin is exactly "Titanic's reported collision position (41 deg 46 min N, 50 deg 14 min W)" | Exact match |
| "it must have been about 11.40 that the casualty happened, at night." | BOT-D02, L139-L200, `verified_exact` | `E03.collision` at 23:40 | Exact to the minute |
| "and at about 2 a.m. on the following day foundered in about the same locality, and loss of life thereby ensued or occurred." | BOT-D01-Order, L1-L35, `verified_exact` | `E11.foundering` at 02:20 | +20 min from the Order's "about 2 a.m." |
| "The course was altered at 5.50." | BOT-D13-Boxhall01, L1-L156, `verified_exact` | `E02.course-alteration` at 17:50 (t = 31,800 s after 09:00) | Exact |
| "Nineteen and one-half to twenty miles from the position given me by the Titanic." / "I should put it at something like seven or eight." | US-D08-Lord01, L1-L305, `loc_mismatch` / BOT-D36-Arguments03, L105-L166, `verified_exact` | `C2.californian-distance`, `discrepancy_distance_m = 22000.0` | The two quoted accounts imply a 20.1-24.1 km difference; 22.0 km lies inside that range |
| "The ship did not and could not have broken in two." / "She parted in two." | BOT-D12-Lightoller01, L852-L983, `verified_exact` / US-D07-Buley01, L646-L859, `verified_exact` | `track.intact.officers` vs `track.breakup.witness`; `C1.breakup`, severity `high`, unresolved | Both accounts preserved as separate tracks; the 1912 record could not settle it, and the modern simulations model a break |
| "No, it was 58 miles, and it took us three and a half hours." | US-D01-Rostron01, L1-L176, `loc_mismatch` | `track.carpathia.rescue` summary: "58 miles away"; waypoints span 106.9 km (66.4 mi) at 8.29 m/s (16.1 kn) | Distance is 14.5% long against 58 mi (93.3 km); implied speed is 11.9% high against 58 mi in 3.5 h (7.41 m/s = 14.4 kn) |

### 1.5 Where it diverges

**Citation audit.** 55 citations: 47 exact quote matches (85.45%), 1 normalised
(1.82%), 52 document matches (94.55%), 34 location matches (61.82%). Statuses:
33 `verified_exact`, 1 `verified_normalized`, 14 `loc_mismatch`, 3
`doc_mismatch`, 4 `not_found`.

- The 14 location misses are all "right document, wrong chunk": e.g.
  US-D08-Lord01 cited L1-L305 but found at L1061-L1273; BOT-D03-Hichens01 cited
  L1-L211 but found at L212-L409; US-D02-Bride01 cited L1-L336 but found at
  L1596-L1896.
- The 3 document mismatches: BOT-D30-Arguments01 (quote found in BOT-D30),
  US-D05-Rowe01 (no match anywhere), BOT-D15-Hendrickson01 (quote found in
  BOT-D05-Hendrickson01).
- The 4 not-found quotes are two distinct passages, each cited twice:
  BOT-D21-Hayes01 ("We go full speed whether there is ice reported or not.")
  and US-D09-Moore01 ("It would be most unwise to go that speed at
  nighttime.").

**Spatial-temporal coherence.** The overall steaming path is coherent: the
first track's 592.4 km across 52,800 steaming seconds is 11.22 m/s = 21.8 kn,
against the declared 11.3 m/s = 22.0 kn. The leg split is not: 09:00-17:50 is
319.2 km in 31,800 s = 19.5 kn, while 17:50-23:40 is 273.2 km in 21,000 s =
25.3 kn. The corner waypoint is misplaced relative to a constant 22 kn track,
even though the total distance is within 4.2 km (0.7%) of 11.3 m/s × 52,800 s.

**Track coverage.** No `official` track exists, although the two inquiry
records are official accounts; the 12 tracks are witness/reconstructed/
telemetry. The official ground truth is represented only through evidence
citations and the two rulings are excluded from the input.

### 1.6 Snap judgment

`citations_grounded` 0.999657, `competing_accounts_separated` 0.999834,
`reconstruction_quality` 2.2015. Quality distribution: Incomplete 0.0028,
Basic 0.0424, Solid 0.7053, Courtroom-grade 0.2495; confidence 0.7024. This is
the highest quality score and the lowest confidence of the three cases, while
the deterministic citation rate is the lowest (61.82%).

---

## 2. Flight 1549

### 2.1 Blinded input

- 1 document (NTSB-AAR-1003), 143 chunks, 256,395 chars, 60,562 tokens.
- 143 of 213 PDF pages kept: Factual Information pp. 18-94 and Appendixes
  pp. 148-213. Analysis, Conclusions, Safety Recommendations, the executive
  summary and the Board Member Statement were stripped.

### 2.2 What Savant produced in one pass

- 9 landmarks, 4 entities, 13 timeline events, 0 sightlines, 4 narrative
  tracks (1 witness, 1 telemetry, 1 official, 1 reconstructed), 3
  contradictions, 45 citations.

### 2.3 Ground-truth sources

**NTSB AAR-10/03** is the official report; its **3D accident animation** is a
rendering of the same event data and is not an independent source. *Sully*
(2016) is a dramatisation of the same flight and decision sequence. Only the
AAR-10/03 Factual Information and Appendixes were in the blinded input, so the
comparison below uses the report's own quoted values; no frame or timing number
is asserted from the animation or the film.

### 2.4 Against the ground truth

| Ground-truth statement (verbatim from the blinded record) | doc_id, loc, verifier status | Reconstruction | Measured comparison |
| --- | --- | --- | --- |
| "cleared the flight for takeoff from runway 4" | NTSB-AAR-1003, p.18, `verified_exact` | `ev_takeoff` at 1524:54, landmark `lga_runway_4` | Consistent |
| "At 1524:57, both thrust levers were advanced" | NTSB-AAR-1003, p.64, `verified_exact` | `ev_takeoff` description: "thrust levers advanced at 1524:57" | Exact |
| "2,818 feet above ground level (agl)" | NTSB-AAR-1003, p.19, `verified_exact` | `ev_bird_impact` z = 859.0 m | 2,818 ft = 858.9 m; 0.1 m difference |
| "highest altitude of about 3,060 feet" | NTSB-AAR-1003, p.64, `verified_exact` | `ev_peak_altitude` z = 932.0 m | 3,060 ft = 932.7 m; 0.7 m difference |
| "125 KCAS with a pitch angle of 9.5°" | NTSB-AAR-1003, p.65, `verified_exact` | `ev_ditching` speed 64.3 m/s, tilt 9.5° | 125 kn = 64.31 m/s; 0.01 m/s difference |
| "turn right 280°" | NTSB-AAR-1003, p.20, `verified_exact` | `ev_right_turn_280` heading 280° | Exact |
| "eight of the 15 runs" / "after a 35-second delay" | NTSB-AAR-1003, p.67, `verified_exact` | `C2.return_lga`, `discrepancy_time_s = 35.0` | Exact |
| "flight number was 1549 not 1539" | NTSB-AAR-1003, p.19, `verified_exact` | `C1.call_sign`, tracks `track_atc` vs `track_fdr_cvr` | Exact |
| "N2 speed was about 83 percent" | NTSB-AAR-1003, p.72, `verified_exact` | `C3.left_engine`, with the later 39% and "no relight" | Exact for the first value |

The NTSB animation and *Sully* tell the same sequence at a coarser grain: both
are downstream of this factual record. *Sully* compresses the 5 min 49 s from
takeoff (1524:54) to ditching (1530:43) into a dramatised decision arc; the
SceneGraph's 13 events preserve the actual timestamps.

### 2.5 Where it diverges

**Citation audit.** 45 citations: 43 exact (95.56%), 2 normalised (4.44%), 45
document matches (100%), 44 location matches (97.78%), 44 fully verified
(97.78%). Statuses: 42 `verified_exact`, 2 `verified_normalized`, 1
`loc_mismatch`. The single miss is `contradictions[2].evidence[0]` ("coming
back up a little bit"), cited p.20 but found on p.192 - a 172-page offset.
This is the best verification rate of the three cases.

**Temporal coherence.** The event chain is internally ordered and complete:
takeoff 1524:54 (t=0) → bird impact 1527:11 (t=137) → engine rollback 1527:15
(t=141) → mayday 1527:33 (t=159) → left turn 220 1527:46 (t=172) → unable
runway 1528:10 (t=196) → Teterboro request 1529:03 (t=249) → brace 1529:11
(t=257) → right turn 280 1529:21 (t=267) → ditching 1530:43 (t=349) →
evacuation 1530:58 (t=364).

### 2.6 Snap judgment

`citations_grounded` 0.999925, `competing_accounts_separated` 0.999894,
`reconstruction_quality` 2.0982 (the lowest of the three). Quality
distribution: Incomplete 0.0021, Basic 0.0377, Solid 0.8202, Courtroom-grade
0.1400; confidence 0.8182 (the highest). Snap ranks this case lowest while the
deterministic verifier ranks it highest.

---

## 3. Key Bridge

### 3.1 Blinded input

- 1 document (NTSB-MIR-2540), 159 chunks, 282,644 chars, 64,533 tokens.
- 159 of 259 PDF pages kept: Factual Information pp. 25-141 and Appendixes
  pp. 213-254. Analysis, Conclusions, Recommendations, the executive summary
  and the Board Member Statement were stripped.

### 3.2 What Savant produced in one pass

- 6 landmarks, 2 entities, 13 timeline events, 0 sightlines, 3 narrative
  tracks (1 official, 1 witness, 1 telemetry), 2 contradictions, 40
  citations.

### 3.3 Ground-truth sources

**NTSB MIR-25/40** is the official report; the **VDR/AIS animation** is a
rendering of the vessel's parametric record (VDR stopped recording parametric
data at 0125:03, while AIS continued transmitting position, speed, heading,
course and rate of turn). The SceneGraph's `vessel_telemetry` track records
exactly that split. All geometric comparisons below are against numbers quoted
in MIR-25/40 itself, not against animation frames.

### 3.4 Against the ground truth

| Ground-truth statement (verbatim from the blinded record) | doc_id, loc, verifier status | Reconstruction | Measured comparison |
| --- | --- | --- | --- |
| "Length (overall) 983.9 ft (299.9 m)" / "Breadth (max.) 158.1 ft (48.2 m)" | NTSB-MIR-2540, p.80, `verified_exact` | `dali` length 299.9 m, width 48.2 m | Exact |
| "heading of 142°, and its bow was about 3,200 feet" | NTSB-MIR-2540, p.37, `verified_exact` | `E1_blackout_1` heading 142°, initial position radius 975.3 m | 3,200 ft = 975.4 m; 0.1 m difference |
| "at 0125:08 (-4:01), the main engine shut down, and propulsion was lost" | NTSB-MIR-2540, p.40, `verified_exact` | `E2_main_engine_shutdown` at 0125:08 (t=8) | Exact |
| "At 0126:38 (-2:31), the senior pilot requested tugboat assistance by radio." | NTSB-MIR-2540, p.44, `verified_exact` | `E6_tug_request` at 0126:38 (t=98) | Exact |
| "At 0127:02 (-2:07), with the vessel at 7.9 knots (9.1 mph) and about 1,500 feet" | NTSB-MIR-2540, p.44, `verified_exact` | `E7_anchor_ordered` at 0127:02, radius 457.2 m | 1,500 ft = 457.2 m; exact |
| "At 0127:46 (-1:23), the ship was about 939 feet (less than one ship length)" / "on a heading of 156.6°" | NTSB-MIR-2540, p.48, `verified_exact` | `E9_0127_46` radius 286.2 m, heading 156.6° | 939 ft = 286.2 m; exact |
| "At 0128:10 (-0:59)" / "began to ground in the mud near Pier 17" | NTSB-MIR-2540, p.49, `verified_exact` / `verified_normalized` | `E10_grounding` at 0128:10, radius 200.0 m | 656 ft = 199.9 m; 0.1 m difference |
| "starboard bow struck the northwest column of Pier 17 of the Key Bridge" | NTSB-MIR-2540, p.49, `verified_exact` | `E12_impact` at 0129:09, (0, 0) | Exact event |
| "At 0129:22, about 13 seconds after the initial impact, Pier 17 collapsed." | NTSB-MIR-2540, p.50, `loc_mismatch` (found p.51) | `E13_pier17_collapse` at 0129:22 (t=262) | 13 s after impact (249 s) |
| "During testing, the EDG successfully started and connected to the emergency bus in less than 45 seconds." | NTSB-MIR-2540, p.85, `verified_normalized` | `C2_edg_start_time`, `discrepancy_time_s = 25.0` | 70 s observed − 45 s criterion = 25 s |
| "The clear space between the two piers was 1,100 feet wide" | NTSB-MIR-2540, p.69, `verified_normalized` | Pier 17 (0, 0) to Pier 18 (264.2, 206.4) | 335.26 m vs 1,100 ft = 335.28 m; 0.02 m difference |

The VDR/AIS animation is a rendering of exactly this parametric record. The
SceneGraph matches every distance that can be checked independently of the
animation's pixels: 3,200 ft, 1,500 ft, 939 ft, 656 ft and 1,100 ft all agree
with coordinates to 0.1 m or better.

### 3.5 Where it diverges

**Citation audit.** 40 citations: 37 exact (92.50%), 3 normalised (7.50%), 40
document matches (100%), 36 location matches (90.00%), 36 fully verified
(90.00%). Statuses: 33 `verified_exact`, 3 `verified_normalized`, 4
`loc_mismatch`. All four misses are one-page offsets: p.42 → found p.43
(twice: `timeline_events[4]` and `contradictions[1]`), p.50 → found p.51
(`timeline_events[12]`), p.85 → found p.84 (`contradictions[1]`).

**Temporal coherence.** Blackout 0125:00 to impact 0129:09 is 249 s = 4 min
9 s; impact to Pier 17 collapse is 13 s. The reconstructed events are
monotonic and the positions lie on the reported heading until the 156.6°
change after 0127:46.

### 3.6 Snap judgment

`citations_grounded` 0.999878, `competing_accounts_separated` 0.999889,
`reconstruction_quality` 2.1303. Quality distribution: Incomplete 0.0020,
Basic 0.0348, Solid 0.7940, Courtroom-grade 0.1691; confidence 0.7920.

---

## 4. Cross-case findings

1. **Scale is the flagship claim, and Titanic is the only case that tests it.**
   Titanic's 3,051,146 manifest tokens is 47.28× Key Bridge's 64,533 and 50.38×
   Flight 1549's 60,562. It also produces the most structure of the three
   (12 tracks, 6 contradictions, 55 citations) in one pass. The two NTSB cases
   are 60-65k-token controls that show what the pipeline does when the corpus
   fits easily in a fraction of the window.

2. **Citation accuracy is a chunking problem even without chunked RAG.**
   Verification is 97.78% (Flight 1549), 90.00% (Key Bridge) and 61.82%
   (Titanic). For Titanic, 52 of 55 citations still point at the right
   document; 14 of the 21 misses are location-only. With 2,085 chunks in
   353 documents, the model finds the witness but not the exact line range.
   That is precisely the failure mode a chunk-based retriever would hide from
   the user, and why the deterministic verifier is part of the pipeline.

3. **Snap's `noul` answers are saturated and do not rank the cases.**
   `citations_grounded` spans 0.999657-0.999925 (spread 0.000268) and
   `competing_accounts_separated` spans 0.999834-0.999894 (spread 0.000059),
   while deterministic verification spans 35.96 percentage points (61.82 to
   97.78). The `score` question compresses to 2.0982-2.2015 (spread 0.1034),
   with "Solid" the mode in all three (0.7053, 0.8202, 0.7940). Snap is a
   consistent sanity check, not a discriminator between cases.

4. **Contradiction density is highest when the record has multiple
   first-person accounts.** Titanic: 6 contradictions / 12 tracks = 0.50;
   Flight 1549: 3 / 4 = 0.75; Key Bridge: 2 / 3 = 0.67. Titanic's are all
   cross-account: breakup vs no breakup, Californian distance, rocket meaning,
   speed in ice, lifeboat No. 15 loading, starboard lowering order. The NTSB
   cases isolate instrumentation vs human perception: steering authority and
   EDG timing (Key Bridge), call sign, LGA return feasibility and left-engine
   indication (Flight 1549).

5. **Ground-truth alignment is strongest for parametric records.** Key
   Bridge's geometry agrees to 0.02-0.1 m against every quoted distance;
   Flight 1549's altitudes agree to 0.1-0.7 m and its ditching speed to 0.01
   m/s. Titanic, which has hundreds of pages of narrative testimony and no
   parametric track, has the weakest citation location rate (61.82%) and the
   weakest leg-speed coherence (19.5 kn vs 25.3 kn on consecutive legs).

6. **The Titanic reconstruction has no `official` track.** Its 12 tracks are
   8 witness, 1 telemetry and 3 reconstructed, although the two inquiry
   records are official. Both NTSB cases include one official track. The
   missing official voice is the clearest coverage gap versus ground truth.

7. **Sightlines are exercised only on Titanic.** Titanic carries 5
   cross-witness sightlines; Flight 1549 and Key Bridge carry 0. The capability
   that motivates single-pass reading - resolving who could see what from
   where - is demonstrated on the flagship but not on the smaller cases.

---

## 5. Score provenance

| File | What it contains |
| --- | --- |
| `examples/titanic.scene.json` | 55 citations, 12 tracks, 6 contradictions, `source_tokens` 3,089,852 |
| `examples/titanic.verify.json` | 55 citations, 34 verified, rate 0.6182. Its `scene` field reads `examples/titanic_v2.scene.json`, an earlier filename; the 55-citation total matches the current scene. |
| `examples/titanic.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `examples/flight1549.scene.json` | 45 citations, 4 tracks, 3 contradictions, `source_tokens` 63,279 |
| `examples/flight1549.verify.json` | 45 citations, 44 verified, rate 0.9778 |
| `examples/flight1549.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `examples/keybridge.scene.json` | 40 citations, 3 tracks, 2 contradictions, `source_tokens` 67,553 |
| `examples/keybridge.verify.json` | 40 citations, 36 verified, rate 0.9000 |
| `examples/keybridge.snap.json` | Snap 1.3 answers and local metrics/verification summary |
| `data/blinded/*_manifest.json` | Corpus document/chunk/char/token totals and blinding policy |

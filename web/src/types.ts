/**
 * TypeScript mirror of engine/schema.py (SceneGraph v1.0) and the
 * verify.json report emitted by engine/verify_citations.py.
 */

export type SourceKind =
  | 'witness_testimony'
  | 'telemetry'
  | 'cvr'
  | 'atc'
  | 'vdr'
  | 'official_report'
  | 'physical_evidence'
  | 'photograph'
  | 'other';

export type AccountType = 'witness' | 'telemetry' | 'official' | 'reconstructed';

export type EntityKind =
  | 'aircraft'
  | 'vessel'
  | 'vehicle'
  | 'person'
  | 'group'
  | 'structure'
  | 'wildlife'
  | 'other';

export type LandmarkKind =
  | 'shoreline'
  | 'bridge'
  | 'pier'
  | 'channel'
  | 'airport'
  | 'runway'
  | 'road'
  | 'building'
  | 'buoy'
  | 'tower'
  | 'other';

export type EventKind =
  | 'impact'
  | 'near_miss'
  | 'loss_of_control'
  | 'engine_failure'
  | 'power_loss'
  | 'ditching'
  | 'grounding'
  | 'bridge_collapse'
  | 'fire'
  | 'evacuation'
  | 'mayday'
  | 'turn'
  | 'climb'
  | 'descent'
  | 'level_flight'
  | 'other';

export type Severity = 'low' | 'medium' | 'high' | 'critical';

export interface Citation {
  doc_id: string;
  loc: string;
  verbatim_quote: string;
  source_kind?: SourceKind;
  witness?: string | null;
  note?: string | null;
}

export interface CaseMeta {
  case_id: string;
  title: string;
  source_corpus: string;
  case_type?: string | null;
  accident_date?: string | null;
  location?: string | null;
  jurisdiction?: string | null;
  compiled_by?: string;
  model?: string | null;
  generated_at?: string | null;
  source_documents?: string[];
  notes?: string | null;
}

export interface MapBounds {
  min_x: number;
  max_x: number;
  min_y: number;
  max_y: number;
  units: 'meters';
  origin_description: string;
  north_axis_deg?: number;
}

export interface Landmark {
  id: string;
  name: string;
  kind: LandmarkKind;
  x: number;
  y: number;
  z?: number | null;
  uncertainty_m?: number | null;
  description?: string | null;
  evidence: Citation[];
}

export interface Entity {
  id: string;
  name: string;
  kind: EntityKind;
  role?: string | null;
  description?: string | null;
  length_m?: number | null;
  width_m?: number | null;
  height_m?: number | null;
  initial_x?: number | null;
  initial_y?: number | null;
  color?: string | null;
  evidence: Citation[];
}

export interface Sightline {
  id?: string | null;
  target_entity_id?: string | null;
  target_landmark_id?: string | null;
  target_x?: number | null;
  target_y?: number | null;
  bearing_deg: number;
  elevation_deg?: number;
  range_m?: number | null;
  blocked?: boolean;
  blocked_by?: string | null;
  description?: string | null;
  evidence: Citation[];
}

export interface TimelineEvent {
  id: string;
  time: string;
  time_seconds?: number | null;
  kind: EventKind;
  entity_id?: string | null;
  landmark_id?: string | null;
  x: number;
  y: number;
  z?: number | null;
  heading_deg: number;
  tilt_deg?: number;
  speed_mps?: number | null;
  description?: string | null;
  sightlines: Sightline[];
  evidence: Citation[];
}

export interface TrackWaypoint {
  time: string;
  time_seconds?: number | null;
  x: number;
  y: number;
  heading_deg: number;
  tilt_deg?: number | null;
  speed_mps?: number | null;
  note?: string | null;
}

export interface NarrativeTrack {
  id: string;
  label: string;
  account_type: AccountType;
  source_name: string;
  entity_id?: string | null;
  confidence: number;
  waypoints: TrackWaypoint[];
  summary?: string | null;
  evidence: Citation[];
}

export interface Contradiction {
  id: string;
  topic: string;
  description: string;
  track_ids: string[];
  event_ids: string[];
  discrepancy_time_s?: number | null;
  discrepancy_distance_m?: number | null;
  severity: Severity;
  resolution?: string | null;
  evidence: Citation[];
}

/* ------------------------------------------------------------------ */
/* Forensic close-up / side-profile choreography                        */
/* ------------------------------------------------------------------ */

export type HullState = 'intact' | 'splitting' | 'broken' | 'collapsed' | 'ditched';

export type StructureKind = 'ship' | 'aircraft' | 'bridge_channel';

/** One compartment along a hull or span, measured bow-to-stern as a fraction. */
export interface CompartmentDef {
  id: string;
  name: string;
  x_start_frac: number;
  x_end_frac: number;
  label: string;
}

/** Physical dimensions and compartment layout of the structure being replayed. */
export interface StructureProfile {
  kind: StructureKind;
  length_m: number;
  beam_or_span_m: number;
  height_m: number;
  funnel_or_engine_count: number;
  hazard_label?: string | null;
  compartments: CompartmentDef[];
}

/** One close-up step of the physical sequence (impact, flooding, breakup, ...). */
export interface ForensicKeyframe {
  event_id?: string | null;
  time: string;
  time_seconds?: number | null;
  label: string;
  close_x_m: number;
  close_y_m: number;
  heading_deg?: number;
  pitch_deg?: number;
  roll_deg?: number;
  altitude_m?: number;
  hazard_x_m?: number | null;
  hazard_y_m?: number | null;
  hazard_label?: string | null;
  breach_start_frac?: number | null;
  breach_end_frac?: number | null;
  flooded_compartments?: string[];
  flood_level_frac?: number;
  lights_on?: boolean;
  funnels_standing?: number | null;
  hull_state?: HullState;
  break_frac?: number | null;
  stern_angle_deg?: number | null;
  alt_track_hull_state?: HullState | null;
  alt_track_label?: string | null;
  lifeboats_launched?: number;
  bridge_span_collapsed?: boolean;
  note?: string | null;
  evidence?: Citation[];
}

/** A close-up, physics-accurate replay of the structure through the accident. */
export interface ForensicReplay {
  profile: StructureProfile;
  close_bounds_m?: number;
  keyframes?: ForensicKeyframe[];
}

export interface SceneStats {
  landmark_count?: number;
  entity_count?: number;
  timeline_event_count?: number;
  sightline_count?: number;
  narrative_track_count?: number;
  contradiction_count?: number;
  citation_count?: number;
  source_documents?: number;
  source_tokens?: number | null;
}

export interface SceneGraph {
  schema_version: '1.0';
  case_meta: CaseMeta;
  map_bounds: MapBounds;
  landmarks: Landmark[];
  entities: Entity[];
  timeline_events: TimelineEvent[];
  narrative_tracks: NarrativeTrack[];
  contradictions: Contradiction[];
  forensic_replay?: ForensicReplay | null;
  stats: SceneStats;
}

/* ------------------------------------------------------------------ */
/* verify.json                                                         */
/* ------------------------------------------------------------------ */

export type VerifyStatus =
  | 'verified_exact'
  | 'verified_normalized'
  | 'loc_mismatch'
  | 'doc_mismatch'
  | 'missing';

export interface VerifySummary {
  total: number;
  exact_quote: number;
  normalized_quote: number;
  doc_match: number;
  loc_match: number;
  verified: number;
  verification_rate: number;
  by_status: Record<string, number>;
}

export interface VerifyResult {
  path: string;
  doc_id: string;
  loc: string;
  quote: string;
  status: string;
  exact: boolean;
  normalized: boolean;
  doc_ok: boolean;
  loc_ok: boolean;
  found_locs: string[] | null;
  note: string;
}

export interface VerifyReport {
  scene: string;
  corpus: string;
  summary: VerifySummary;
  results: VerifyResult[];
}

/* ------------------------------------------------------------------ */
/* snap.json (SubQ Snap 1.3 evaluation)                                 */
/* ------------------------------------------------------------------ */

export interface SnapNuolMetric {
  type: string;
  noul: number;
}

export interface SnapScoreMetric {
  type: string;
  score: number;
  legend: Record<string, string>;
  probabilities?: Record<string, number>;
  confidence?: number;
}

export interface SnapScores {
  citations_grounded: SnapNuolMetric;
  competing_accounts_separated: SnapNuolMetric;
  spatial_temporal_rigor: SnapScoreMetric;
  reconstruction_quality: SnapScoreMetric;
}

export interface SnapReport {
  case_id: string;
  model: string;
  snap_status: string;
  snap: SnapScores;
}

/* ------------------------------------------------------------------ */
/* examples/index.json manifest                                        */
/* ------------------------------------------------------------------ */

export interface CaseIndexEntry {
  case_id: string;
  title: string;
  scene: string;
  verify: string | null;
  snap?: string | null;
  accident_date: string | null;
  location: string | null;
  stats?: SceneStats;
}

export interface CaseIndex {
  generated_at?: string;
  cases: CaseIndexEntry[];
}

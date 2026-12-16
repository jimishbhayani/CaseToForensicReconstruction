/**
 * Smooth sampling of a ForensicReplay.
 *
 * Continuous quantities (positions, angles, flood level, boat count, ...) are
 * interpolated between neighbouring keyframes. Discrete quantities (hull state,
 * lights, bridge collapse, active citations) hold the value of the keyframe
 * that is currently in force, while sets such as the flooded compartments fade
 * in/out so the transition still reads as motion rather than a hard cut.
 *
 * Ported from remotion/src/lib/forensicInterp.ts so the interactive app and the
 * rendered exhibit interpret a replay identically.
 */

import { lerp, lerpAngle, sample } from './interpolate';
import { formatClockOfDay, parseTimeLabel } from './format';
import type { Citation, ForensicKeyframe, ForensicReplay, HullState } from '../types';

export interface ForensicKeyPoint extends ForensicKeyframe {
  /** Seconds on the replay's own clock. */
  t: number;
  /** Original index in `replay.keyframes`. */
  index: number;
  /** Absolute wall-clock seconds, unwrapped across midnight (may exceed 86400). */
  clock: number | null;
}

export interface ForensicState {
  /** Index of the keyframe currently in force (the "from" side). */
  index: number;
  /** Blend toward the next keyframe, 0..1. */
  blend: number;
  t: number;
  label: string;
  timeLabel: string;
  /** Wall-clock label interpolated across midnight, e.g. "00:05:30". */
  clockLabel: string;
  eventId: string | null;
  note: string | null;

  close_x_m: number;
  close_y_m: number;
  heading_deg: number;
  pitch_deg: number;
  roll_deg: number;
  altitude_m: number;
  hazard_x_m: number | null;
  hazard_y_m: number | null;
  hazard_label: string | null;
  breach_start_frac: number | null;
  breach_end_frac: number | null;

  flooded_compartments: string[];
  /** Per-compartment water fill, 0..1 of the compartment height. */
  compartment_fill: Record<string, number>;
  flood_level_frac: number;

  lights_on: boolean;
  funnels_standing: number | null;
  hull_state: HullState;
  break_frac: number | null;
  stern_angle_deg: number | null;
  alt_track_hull_state: HullState | null;
  alt_track_label: string | null;
  lifeboats_launched: number;
  bridge_span_collapsed: boolean;
  evidence: Citation[];

  /** Position of this instant along the whole keyframe sequence, 0..1. */
  progress: number;
}

const finite = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * Parse a forensic keyframe clock label. Two-part labels such as "23:39" are
 * wall-clock HH:MM here (not mm:ss), which is what makes midnight unwrapping
 * below work; "T+04:09" style durations still fall through to parseTimeLabel.
 */
function parseForensicTime(label: string): number | null {
  const text = label.trim();
  const hm = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (hm) return Number(hm[1]) * 3600 + Number(hm[2]) * 60;
  const hms = /^(\d{1,2}):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(text);
  if (hms) return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]);
  return parseTimeLabel(text);
}

/** Resolve keyframe times: explicit seconds win, otherwise parse labels. */
export function forensicKeyPoints(replay: ForensicReplay): ForensicKeyPoint[] {
  const keyframes = replay.keyframes ?? [];
  const raw = keyframes.map((keyframe) => keyframe.time_seconds);
  const parsed = keyframes.map((keyframe) => parseForensicTime(keyframe.time));

  // Keyframes are chronological, so unwrap clock labels that cross midnight
  // (23:39 -> 00:05 -> 02:20) instead of letting 00:05 sort before 23:39.
  let dayOffset = 0;
  let previous: number | null = null;
  const unwrapped = parsed.map((value) => {
    if (value == null) return null;
    let result = value + dayOffset;
    if (previous != null && result < previous - 43200) {
      dayOffset += 86400;
      result += 86400;
    }
    previous = result;
    return result;
  });
  const base = unwrapped.find((value) => value != null) ?? 0;
  const parsedTimes = unwrapped.map((value) => (value == null ? null : value - base));
  const rawTimes = raw.map((value) => (finite(value) ? value : null));
  const monotonic = (values: Array<number | null>): boolean => {
    let previousValue = -Infinity;
    for (const value of values) {
      if (value == null || value < previousValue - 1e-9) return false;
      previousValue = value;
    }
    return true;
  };
  // Prefer explicit seconds unless they disagree with the chronological file
  // order; then the human time labels are the more trustworthy clock.
  const useParsed = monotonic(parsedTimes) && !monotonic(rawTimes);

  return keyframes
    .map((keyframe, index) => {
      const t = useParsed
        ? (parsedTimes[index] ?? index)
        : (rawTimes[index] ?? parsedTimes[index] ?? index);
      return { ...keyframe, t, index, clock: unwrapped[index] ?? null };
    })
    .sort((a, b) => a.t - b.t);
}

export function forensicDuration(replay: ForensicReplay): number {
  const points = forensicKeyPoints(replay);
  if (!points.length) return 1;
  return Math.max(1e-3, points[points.length - 1].t - points[0].t);
}

/**
 * Wall-clock label at time `t`, interpolated between keyframe labels. Handles
 * sequences that cross midnight because `clock` is unwrapped past 86400.
 */
export function forensicClockAt(replay: ForensicReplay, t: number): string | null {
  const points = forensicKeyPoints(replay);
  if (!points.length) return null;
  if (points.length === 1) return points[0].time;
  const s = sample(points, t);
  if (!s) return points[0].time;
  const { a, b, f } = s;
  if (a.clock == null && b.clock == null) return a.time;
  const clockA = a.clock ?? b.clock!;
  const clockB = b.clock ?? a.clock!;
  return formatClockOfDay(lerp(clockA, clockB, f));
}

function lerpNullable(
  a: number | null | undefined,
  b: number | null | undefined,
  f: number,
): number | null {
  if (a == null && b == null) return null;
  if (a == null) return b ?? null;
  if (b == null) return a;
  return lerp(a, b, f);
}

/** Sample the replay at a time in seconds. */
export function forensicStateAt(replay: ForensicReplay, t: number): ForensicState {
  const points = forensicKeyPoints(replay);
  if (!points.length) {
    return {
      index: 0,
      blend: 0,
      t: 0,
      label: 'No forensic keyframes',
      timeLabel: '--:--',
      clockLabel: '--:--',
      eventId: null,
      note: null,
      close_x_m: 0,
      close_y_m: 0,
      heading_deg: 0,
      pitch_deg: 0,
      roll_deg: 0,
      altitude_m: 0,
      hazard_x_m: null,
      hazard_y_m: null,
      hazard_label: replay.profile.hazard_label ?? null,
      breach_start_frac: null,
      breach_end_frac: null,
      flooded_compartments: [],
      compartment_fill: {},
      flood_level_frac: 0,
      lights_on: true,
      funnels_standing: null,
      hull_state: 'intact',
      break_frac: null,
      stern_angle_deg: null,
      alt_track_hull_state: null,
      alt_track_label: null,
      lifeboats_launched: 0,
      bridge_span_collapsed: false,
      evidence: [],
      progress: 0,
    };
  }

  const s = sample(points, t)!;
  const a = s.a;
  const b = s.b;
  const f = s.f;

  // Flooded set: union of both sides with a fade factor per compartment.
  const aSet = new Set(a.flooded_compartments ?? []);
  const bSet = new Set(b.flooded_compartments ?? []);
  const ids = Array.from(new Set([...aSet, ...bSet]));
  const level = lerp(a.flood_level_frac ?? 0, b.flood_level_frac ?? 0, f);
  const compartmentFill: Record<string, number> = {};
  for (const id of ids) {
    const inA = aSet.has(id);
    const inB = bSet.has(id);
    const factor = inA && inB ? 1 : inA ? 1 - f : f;
    compartmentFill[id] = level * factor;
  }
  const flooded = ids.filter((id) => compartmentFill[id] > 0.02);

  // Carry forward the last known funnels_standing across subsequent null keyframes.
  let lastKnownFunnels: number | null = null;
  for (let i = 0; i <= a.index; i++) {
    if (points[i].funnels_standing != null) lastKnownFunnels = points[i].funnels_standing!;
  }
  const funnelsA = a.funnels_standing ?? lastKnownFunnels;
  const funnelsB = b.funnels_standing ?? funnelsA;

  // Competing account: prefer whichever side of the pair actually carries it.
  const altSource = a.alt_track_hull_state != null || a.alt_track_label != null ? a : b;

  const evidence = (a.evidence?.length ? a.evidence : b.evidence) ?? [];

  return {
    index: a.index,
    blend: f,
    t,
    label: a.label,
    timeLabel: a.time,
    clockLabel: forensicClockAt(replay, t) ?? a.time,
    eventId: a.event_id ?? null,
    note: a.note ?? null,

    close_x_m: lerp(a.close_x_m, b.close_x_m, f),
    close_y_m: lerp(a.close_y_m, b.close_y_m, f),
    heading_deg: lerpAngle(a.heading_deg ?? 0, b.heading_deg ?? 0, f),
    pitch_deg: lerp(a.pitch_deg ?? 0, b.pitch_deg ?? 0, f),
    roll_deg: lerp(a.roll_deg ?? 0, b.roll_deg ?? 0, f),
    altitude_m: lerp(a.altitude_m ?? 0, b.altitude_m ?? 0, f),
    hazard_x_m: lerpNullable(a.hazard_x_m, b.hazard_x_m, f),
    hazard_y_m: lerpNullable(a.hazard_y_m, b.hazard_y_m, f),
    hazard_label: a.hazard_label ?? replay.profile.hazard_label ?? null,
    breach_start_frac: lerpNullable(a.breach_start_frac, b.breach_start_frac, f),
    breach_end_frac: lerpNullable(a.breach_end_frac, b.breach_end_frac, f),

    flooded_compartments: flooded,
    compartment_fill: compartmentFill,
    flood_level_frac: level,

    lights_on: a.lights_on ?? true,
    funnels_standing: lerpNullable(funnelsA, funnelsB, f),
    hull_state: a.hull_state ?? 'intact',
    break_frac: lerpNullable(a.break_frac, b.break_frac, f),
    stern_angle_deg: lerpNullable(a.stern_angle_deg, b.stern_angle_deg, f),
    alt_track_hull_state: altSource.alt_track_hull_state ?? null,
    alt_track_label: altSource.alt_track_label ?? null,
    lifeboats_launched: lerp(a.lifeboats_launched ?? 0, b.lifeboats_launched ?? 0, f),
    bridge_span_collapsed: a.bridge_span_collapsed ?? false,
    evidence,

    progress:
      points.length > 1 ? Math.min(1, Math.max(0, (a.index + f) / (points.length - 1))) : 1,
  };
}

/**
 * Map a timeline timestamp `t` onto `[0, 1]` using capped inter-keyframe gap
 * weights so dense active phases retain true proportional spacing while sparse
 * post-incident tails do not squash them.
 */
export function forensicCompressedXFrac(points: ForensicKeyPoint[], t: number): number {
  if (points.length <= 1) return 0;
  const gaps: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const dt = points[i].t - points[i - 1].t;
    if (dt > 0) gaps.push(dt);
  }
  if (!gaps.length) return 0;
  const sorted = [...gaps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const cap = Math.max(median * 2.5, 1e-3);

  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const dt = Math.max(0, points[i].t - points[i - 1].t);
    total += Math.min(dt, cap);
    cum.push(total);
  }
  if (total <= 0) return 0;

  if (t <= points[0].t) return 0;
  const last = points.length - 1;
  if (t >= points[last].t) return 1;

  for (let i = 1; i < points.length; i++) {
    if (t <= points[i].t) {
      const dt = points[i].t - points[i - 1].t;
      const frac = dt > 0 ? (t - points[i - 1].t) / dt : 0;
      const w = cum[i - 1] + frac * (cum[i] - cum[i - 1]);
      return w / total;
    }
  }
  return 1;
}

/** Full keyframe positions up to `t`, for drawing trajectory trails. */
export function forensicTrail(replay: ForensicReplay, t: number): Array<{ x: number; y: number }> {
  const points = forensicKeyPoints(replay);
  const trail = points.filter((point) => point.t <= t).map((point) => ({ x: point.close_x_m, y: point.close_y_m }));
  const state = forensicStateAt(replay, t);
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(last.x - state.close_x_m, last.y - state.close_y_m) > 1e-6) {
    trail.push({ x: state.close_x_m, y: state.close_y_m });
  }
  return trail;
}

/** First keyframe at/after `t` that floods the given compartment. */
export function firstFloodPoint(replay: ForensicReplay, compartmentId: string): ForensicKeyPoint | null {
  return (
    forensicKeyPoints(replay).find((point) => (point.flooded_compartments ?? []).includes(compartmentId)) ?? null
  );
}

function cleanShortLabel(raw: string, stripPrefix?: RegExp): string {
  let text = raw.trim();
  if (stripPrefix) text = text.replace(stripPrefix, '').trim();
  text = text.split(/[,(–—-]/)[0]?.trim() || text;
  if (text.length > 22) text = `${text.slice(0, 21).trimEnd()}…`;
  return text.toUpperCase();
}

/**
 * Derive a concise, case-agnostic label for the forensic stage hazard/structure
 * (e.g. "ICEBERG", "CANADA GEESE", "PIER 17", "SHOAL", "TERRAIN").
 * Priority: keyframe hazard_label -> profile hazard_label -> scene inference -> generic fallback.
 */
export function resolveHazardLabel(
  scene: { entities?: Array<{ id?: string; name: string; kind: string; role?: string | null }>; landmarks?: Array<{ id?: string; name: string; kind: string }> },
  profile: { kind: string; hazard_label?: string | null },
  state: { hazard_label?: string | null },
): string {
  const explicit = state.hazard_label?.trim() || profile.hazard_label?.trim();
  if (explicit) return explicit.toUpperCase();

  if (profile.kind === 'bridge_channel') {
    const landmarks = scene.landmarks ?? [];
    const pier =
      landmarks.find((lm) => /\b(pier|pylon|abutment|tower)\b/i.test(`${lm.id ?? ''} ${lm.name}`)) ??
      landmarks.find((lm) => lm.kind === 'bridge') ??
      landmarks.find((lm) => lm.kind === 'pier');
    if (pier?.name) return cleanShortLabel(pier.name);
    return 'BRIDGE PIER';
  }

  if (profile.kind === 'aircraft') {
    const hazard = (scene.entities ?? []).find(
      (ent) =>
        ent.kind === 'wildlife' ||
        /\b(hazard|bird|flock|strike|drone|terrain|weather)\b/i.test(`${ent.role ?? ''} ${ent.name}`),
    );
    if (hazard?.name) return cleanShortLabel(hazard.name, /^flock of\s+/i);
    return 'HAZARD';
  }

  const hazard = (scene.entities ?? []).find(
    (ent) =>
      /\b(hazard|ice|berg|reef|shoal|rock|obstacle|collision|allision)\b/i.test(`${ent.role ?? ''} ${ent.name}`) ||
      ent.kind === 'other',
  );
  if (hazard?.name) return cleanShortLabel(hazard.name);
  return 'HAZARD';
}

/** Derive a short uppercase vessel name for the bridge-channel compartment inset. */
export function resolveVesselLabel(
  scene: { entities?: Array<{ name: string; kind: string }> },
): string {
  const vessel = (scene.entities ?? []).find((ent) => ent.kind === 'vessel' || ent.kind === 'ship');
  if (vessel?.name) return cleanShortLabel(vessel.name);
  return 'VESSEL';
}


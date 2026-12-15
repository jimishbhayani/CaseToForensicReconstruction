/** Time normalisation and pose sampling across scene events / narrative tracks. */

import type { ForensicReplay, NarrativeTrack, SceneGraph, TimelineEvent } from '../types';
import { formatClockOfDay, parseTimeLabel } from './format';
import { forensicClockAt, forensicDuration } from './forensicInterp';
import type { PosePoint } from './interpolate';

export interface TimedEvent {
  event: TimelineEvent;
  t: number;
}

/**
 * Resolve relative times for a list: explicit time_seconds wins, otherwise
 * parse the human time labels and subtract the first one.
 */
function resolveTimes<T>(
  items: T[],
  getSeconds: (item: T) => number | null | undefined,
  getLabel: (item: T) => string,
): number[] {
  const raw = items.map(getSeconds);
  if (raw.every((value): value is number => typeof value === 'number' && Number.isFinite(value))) {
    return raw;
  }

  const parsed = items.map((item) => parseTimeLabel(getLabel(item)));
  const base = parsed.find((value) => value != null) ?? null;

  return raw.map((value, index) => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (parsed[index] != null && base != null) return parsed[index]! - base;
    return index;
  });
}

export function timedEvents(scene: SceneGraph): TimedEvent[] {
  const times = resolveTimes(
    scene.timeline_events,
    (event) => event.time_seconds,
    (event) => event.time,
  );
  return scene.timeline_events
    .map((event, index) => ({ event, t: times[index] }))
    .sort((a, b) => a.t - b.t);
}

export function trackTimes(track: NarrativeTrack): number[] {
  return resolveTimes(
    track.waypoints,
    (waypoint) => waypoint.time_seconds,
    (waypoint) => waypoint.time,
  );
}

export function trackPosePoints(track: NarrativeTrack): PosePoint[] {
  const times = trackTimes(track);
  return track.waypoints
    .map((waypoint, index) => ({
      t: times[index],
      x: waypoint.x,
      y: waypoint.y,
      z: null,
      heading: waypoint.heading_deg,
      tilt: waypoint.tilt_deg ?? null,
      speed: waypoint.speed_mps ?? null,
    }))
    .sort((a, b) => a.t - b.t);
}

export function sceneDuration(scene: SceneGraph): number {
  const times = [
    ...timedEvents(scene).map((item) => item.t),
    ...scene.narrative_tracks.flatMap((track) => trackTimes(track)),
  ];
  // A forensic replay can run well past the last timeline event (e.g. Titanic's
  // foundering at 02:20 vs. the last event at 01:10), and it is the authoritative
  // clock for the whole accident, so it defines the scrub range whenever one is
  // present. Without one the old behaviour holds.
  const replayDuration =
    scene.forensic_replay && (scene.forensic_replay.keyframes?.length ?? 0) > 0
      ? forensicDuration(scene.forensic_replay)
      : 0;
  if (replayDuration > 0) return Math.max(1, replayDuration);
  if (!times.length) return 1;
  return Math.max(1, Math.max(...times));
}

/** Entity poses derived from timeline events (entities may have several). */
export function entityPosePoints(scene: SceneGraph): Map<string, PosePoint[]> {
  const byEntity = new Map<string, PosePoint[]>();
  for (const { event, t } of timedEvents(scene)) {
    if (!event.entity_id) continue;
    const points = byEntity.get(event.entity_id) ?? [];
    points.push({
      t,
      x: event.x,
      y: event.y,
      z: event.z ?? null,
      heading: event.heading_deg,
      tilt: event.tilt_deg ?? null,
      speed: event.speed_mps ?? null,
    });
    byEntity.set(event.entity_id, points);
  }
  for (const points of byEntity.values()) points.sort((a, b) => a.t - b.t);
  return byEntity;
}

/** Last event at or before t (falls back to the first event). */
export function activeEventAt(events: TimedEvent[], t: number): TimedEvent | null {
  if (!events.length) return null;
  let found: TimedEvent | null = null;
  for (const item of events) {
    if (item.t <= t + 1e-6) found = item;
    else break;
  }
  return found ?? events[0];
}

/**
 * Wall-clock label at time `t`. A forensic replay carries its own unwrapped
 * clock (which may cross midnight), so it wins when present; otherwise the
 * label is interpolated from the first event's time string.
 */
export function clockAt(events: TimedEvent[], t: number, forensic?: ForensicReplay | null): string {
  if (forensic && (forensic.keyframes?.length ?? 0) > 0) {
    const label = forensicClockAt(forensic, t);
    if (label != null) return label;
  }
  const first = events[0];
  if (!first) return '--:--:--';
  const base = parseTimeLabel(first.event.time);
  if (base == null) return first.event.time;
  return formatClockOfDay(base + (t - first.t));
}

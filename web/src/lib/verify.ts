/** Joins scene citations to verify.json results by pydantic-style path. */

import type { Citation, SceneGraph, VerifyReport, VerifyResult, VerifyStatus } from '../types';

export interface CitationEntry {
  path: string;
  citation: Citation;
  ownerKind: 'landmark' | 'entity' | 'event' | 'sightline' | 'track' | 'contradiction' | 'forensic';
  ownerId: string;
  ownerLabel: string;
  eventId: string | null;
}

export const STATUS_ORDER: VerifyStatus[] = [
  'verified_exact',
  'verified_normalized',
  'loc_mismatch',
  'doc_mismatch',
  'missing',
];

export const STATUS_LABELS: Record<VerifyStatus, string> = {
  verified_exact: 'Verified exact',
  verified_normalized: 'Verified normalized',
  loc_mismatch: 'Loc mismatch',
  doc_mismatch: 'Doc mismatch',
  missing: 'Missing',
};

export const STATUS_SHORT: Record<VerifyStatus, string> = {
  verified_exact: 'EXACT',
  verified_normalized: 'NORMALIZED',
  loc_mismatch: 'LOC MISMATCH',
  doc_mismatch: 'DOC MISMATCH',
  missing: 'MISSING',
};

export function normalizeStatus(status: string | undefined | null): VerifyStatus {
  return STATUS_ORDER.includes(status as VerifyStatus) ? (status as VerifyStatus) : 'missing';
}

/** Every citation in the scene, in schema order, with its pydantic path. */
export function citationEntries(scene: SceneGraph): CitationEntry[] {
  const entries: CitationEntry[] = [];

  scene.landmarks.forEach((landmark, i) => {
    landmark.evidence.forEach((citation, j) => {
      entries.push({
        path: `landmarks[${i}].evidence[${j}]`,
        citation,
        ownerKind: 'landmark',
        ownerId: landmark.id,
        ownerLabel: `Landmark · ${landmark.name}`,
        eventId: null,
      });
    });
  });

  scene.entities.forEach((entity, i) => {
    entity.evidence.forEach((citation, j) => {
      entries.push({
        path: `entities[${i}].evidence[${j}]`,
        citation,
        ownerKind: 'entity',
        ownerId: entity.id,
        ownerLabel: `Entity · ${entity.name}`,
        eventId: null,
      });
    });
  });

  scene.timeline_events.forEach((event, i) => {
    event.evidence.forEach((citation, j) => {
      entries.push({
        path: `timeline_events[${i}].evidence[${j}]`,
        citation,
        ownerKind: 'event',
        ownerId: event.id,
        ownerLabel: `Event · ${event.id}`,
        eventId: event.id,
      });
    });
    event.sightlines.forEach((sightline, k) => {
      sightline.evidence.forEach((citation, j) => {
        entries.push({
          path: `timeline_events[${i}].sightlines[${k}].evidence[${j}]`,
          citation,
          ownerKind: 'sightline',
          ownerId: sightline.id ?? `${event.id}:sightline:${k}`,
          ownerLabel: `Sightline · ${event.id}`,
          eventId: event.id,
        });
      });
    });
  });

  scene.narrative_tracks.forEach((track, i) => {
    track.evidence.forEach((citation, j) => {
      entries.push({
        path: `narrative_tracks[${i}].evidence[${j}]`,
        citation,
        ownerKind: 'track',
        ownerId: track.id,
        ownerLabel: `Narrative track · ${track.label}`,
        eventId: null,
      });
    });
  });

  scene.contradictions.forEach((contradiction, i) => {
    contradiction.evidence.forEach((citation, j) => {
      entries.push({
        path: `contradictions[${i}].evidence[${j}]`,
        citation,
        ownerKind: 'contradiction',
        ownerId: contradiction.id,
        ownerLabel: `Contradiction · ${contradiction.topic}`,
        eventId: null,
      });
    });
  });

  (scene.forensic_replay?.keyframes ?? []).forEach((keyframe, i) => {
    (keyframe.evidence ?? []).forEach((citation, j) => {
      entries.push({
        path: `forensic_replay.keyframes[${i}].evidence[${j}]`,
        citation,
        ownerKind: 'forensic',
        ownerId: `forensic:${i}`,
        ownerLabel: `Forensic step · ${keyframe.label}`,
        eventId: keyframe.event_id ?? null,
      });
    });
  });

  return entries;
}

export function verifyResultMap(report: VerifyReport | null): Map<string, VerifyResult> {
  const map = new Map<string, VerifyResult>();
  if (!report) return map;
  for (const result of report.results) map.set(result.path, result);
  return map;
}

export function statusFor(entry: CitationEntry, results: Map<string, VerifyResult>): VerifyStatus {
  return normalizeStatus(results.get(entry.path)?.status);
}

export interface StatusCounts {
  verified_exact: number;
  verified_normalized: number;
  loc_mismatch: number;
  doc_mismatch: number;
  missing: number;
}

export function countStatuses(entries: CitationEntry[], results: Map<string, VerifyResult>): StatusCounts {
  const counts: StatusCounts = {
    verified_exact: 0,
    verified_normalized: 0,
    loc_mismatch: 0,
    doc_mismatch: 0,
    missing: 0,
  };
  for (const entry of entries) counts[statusFor(entry, results)] += 1;
  return counts;
}

export function verificationRate(report: VerifyReport | null): number | null {
  if (!report) return null;
  return report.summary.verification_rate ?? null;
}

export function quoteMatchRate(report: VerifyReport | null): number | null {
  if (!report || !report.summary.total) return null;
  const matched = (report.summary.exact_quote ?? 0) + (report.summary.normalized_quote ?? 0);
  return Math.min(1, matched / report.summary.total);
}

export function verificationTone(
  rate: number | null,
  quoteRate?: number | null,
): 'green' | 'amber' | 'red' | 'neutral' {
  if (rate == null) return 'neutral';
  if (rate >= 0.95) return 'green';
  if (rate >= 0.8 || (quoteRate != null && quoteRate >= 0.75)) return 'amber';
  return 'red';
}

/** Joins scene citations to verify.json results by pydantic-style path. */

import type { SceneGraph, VerifyReport, VerifyResult } from './types';

export type VerifyStatus =
  | 'verified_exact'
  | 'verified_normalized'
  | 'loc_mismatch'
  | 'doc_mismatch'
  | 'missing';

const STATUS_ORDER: VerifyStatus[] = [
  'verified_exact',
  'verified_normalized',
  'loc_mismatch',
  'doc_mismatch',
  'missing',
];

export function normalizeStatus(status: string | undefined | null): VerifyStatus {
  return STATUS_ORDER.includes(status as VerifyStatus) ? (status as VerifyStatus) : 'missing';
}

export function verifyResultMap(report: VerifyReport | null | undefined): Map<string, VerifyResult> {
  const map = new Map<string, VerifyResult>();
  if (!report) return map;
  for (const result of report.results) map.set(result.path, result);
  return map;
}

export function eventEvidenceResult(
  results: Map<string, VerifyResult>,
  eventIndex: number,
  evidenceIndex: number,
): VerifyResult | null {
  return results.get(`timeline_events[${eventIndex}].evidence[${evidenceIndex}]`) ?? null;
}

export function verificationRate(report: VerifyReport | null | undefined): number | null {
  if (!report) return null;
  if (typeof report.summary?.verification_rate === 'number') return report.summary.verification_rate;
  const total = report.summary?.total ?? 0;
  const verified = report.summary?.verified ?? 0;
  return total > 0 ? verified / total : null;
}

export interface StatusCounts {
  verified_exact: number;
  verified_normalized: number;
  loc_mismatch: number;
  doc_mismatch: number;
  missing: number;
}

export function countStatusesFromReport(report: VerifyReport | null | undefined): StatusCounts {
  const counts: StatusCounts = {
    verified_exact: 0,
    verified_normalized: 0,
    loc_mismatch: 0,
    doc_mismatch: 0,
    missing: 0,
  };
  if (!report) return counts;
  for (const result of report.results) counts[normalizeStatus(result.status)] += 1;
  return counts;
}

/** Total citations present in a scene (fallback when no verify report exists). */
export function sceneCitationCount(scene: SceneGraph): number {
  let count = 0;
  for (const landmark of scene.landmarks) count += landmark.evidence.length;
  for (const entity of scene.entities) count += entity.evidence.length;
  for (const event of scene.timeline_events) {
    count += event.evidence.length;
    for (const sightline of event.sightlines) count += sightline.evidence.length;
  }
  for (const track of scene.narrative_tracks) count += track.evidence.length;
  for (const contradiction of scene.contradictions) count += contradiction.evidence.length;
  return count;
}

export function statusLabel(status: VerifyStatus): string {
  switch (status) {
    case 'verified_exact':
      return 'VERIFIED · EXACT';
    case 'verified_normalized':
      return 'VERIFIED · NORMALIZED';
    case 'loc_mismatch':
      return 'LOC MISMATCH';
    case 'doc_mismatch':
      return 'DOC MISMATCH';
    default:
      return 'UNVERIFIED';
  }
}

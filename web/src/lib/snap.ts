/** Helpers for the SubQ Snap 1.3 evaluation report. */
import type { SnapReport } from '../types';
import { formatPercent } from './format';

/** The headline score shown in the header pill (reconstruction quality, 0-3). */
export function snapHeadlineScore(snap: SnapReport | null): number | null {
  if (!snap || snap.snap_status !== 'ok') return null;
  const score = snap.snap.reconstruction_quality?.score;
  return typeof score === 'number' && Number.isFinite(score) ? score : null;
}

/** Nearest qualitative label for a fractional 0-3 score. */
export function legendLabel(score: number, legend: Record<string, string> | undefined): string {
  if (!legend) return '';
  const rounded = Math.max(0, Math.min(3, Math.round(score)));
  return legend[String(rounded)] ?? '';
}

/** 2.346 -> "2.35". */
export function formatSnapScore(score: number): string {
  return score.toFixed(2);
}

export type SnapTone = 'green' | 'cyan' | 'amber' | 'red' | 'neutral';

export function snapTone(snap: SnapReport | null): SnapTone {
  const score = snapHeadlineScore(snap);
  if (score == null) return 'neutral';
  if (score >= 2.5) return 'green';
  if (score >= 1.75) return 'cyan';
  if (score >= 1) return 'amber';
  return 'red';
}

/** Multi-line tooltip breaking down all four Snap scores. */
export function snapTooltip(snap: SnapReport): string {
  if (snap.snap_status !== 'ok') return `SubQ Snap 1.3 (${snap.model}) · status: ${snap.snap_status}`;

  const { snap: scores } = snap;
  const rigor = scores.spatial_temporal_rigor;
  const quality = scores.reconstruction_quality;
  return [
    `SubQ Snap 1.3 · ${snap.model}`,
    `Citations grounded: ${formatPercent(scores.citations_grounded.noul, 2)}`,
    `Competing accounts separated: ${formatPercent(scores.competing_accounts_separated.noul, 2)}`,
    `Spatial-temporal rigor: ${formatSnapScore(rigor.score)}/3 · ${legendLabel(rigor.score, rigor.legend)}`,
    `Reconstruction quality: ${formatSnapScore(quality.score)}/3 · ${legendLabel(quality.score, quality.legend)}`,
  ].join('\n');
}

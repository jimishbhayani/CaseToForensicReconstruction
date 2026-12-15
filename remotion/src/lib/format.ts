/** Number / time / coordinate formatting helpers (mirrors web/src/lib/format.ts). */

function trimZeros(value: string): string {
  return value.includes('.') ? value.replace(/\.?0+$/, '') : value;
}

function pad2(value: number): string {
  return String(Math.floor(value)).padStart(2, '0');
}

/** 63279 -> "63.3K", 3090000 -> "3.09M". */
export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${trimZeros((value / 1e9).toFixed(2))}B`;
  if (abs >= 1e6) return `${trimZeros((value / 1e6).toFixed(2))}M`;
  if (abs >= 1e3) return `${trimZeros((value / 1e3).toFixed(1))}K`;
  return String(Math.round(value));
}

export function formatTokens(value: number | null | undefined): string {
  return value == null ? 'tokens N/A' : `${formatCompactNumber(value)} tokens`;
}

/** 0.9778 -> "97.8%". */
export function formatPercent(fraction: number | null | undefined, digits = 1): string {
  if (fraction == null || !Number.isFinite(fraction)) return '—';
  return `${trimZeros((fraction * 100).toFixed(digits))}%`;
}

/** Seconds -> "m:ss" or "h:mm:ss" (no sign). */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

/** Seconds offset -> "T+m:ss". */
export function formatElapsed(seconds: number): string {
  return `T+${formatDuration(seconds)}`;
}

/** Seconds-of-day -> "HH:MM:SS". */
export function formatClockOfDay(seconds: number): string {
  const wrapped = ((seconds % 86400) + 86400) % 86400;
  const h = Math.floor(wrapped / 3600);
  const m = Math.floor((wrapped % 3600) / 60);
  const s = Math.floor(wrapped % 60);
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

/**
 * Parse the many time spellings accepted by the schema:
 * "1524:54", "15:24:54", "T+00:00:42", "T+04:09", "04:09", ISO-8601.
 */
export function parseTimeLabel(label: string): number | null {
  const text = label.trim();
  if (!text) return null;

  const tPlus = /^T\+?(\d+):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (tPlus) {
    const a = Number(tPlus[1]);
    const b = Number(tPlus[2]);
    const c = tPlus[3] === undefined ? null : Number(tPlus[3]);
    return c === null ? a * 60 + b : a * 3600 + b * 60 + c;
  }

  // "1524:54" = HHMM:SS
  const hhmmss = /^(\d{2})(\d{2}):(\d{2})$/.exec(text);
  if (hhmmss) {
    return Number(hhmmss[1]) * 3600 + Number(hhmmss[2]) * 60 + Number(hhmmss[3]);
  }

  const hms = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(text);
  if (hms) return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]);

  const ms = /^(\d{1,3}):(\d{2})$/.exec(text);
  if (ms) return Number(ms[1]) * 60 + Number(ms[2]);

  const epochMs = Date.parse(text);
  if (!Number.isNaN(epochMs)) return epochMs / 1000;

  return null;
}

/** Human distance: 850 -> "850 m", 2500 -> "2.5 km". */
export function formatMeters(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 10000) return `${trimZeros((value / 1000).toFixed(1))} km`;
  if (abs >= 1000) return `${trimZeros((value / 1000).toFixed(2))} km`;
  return `${Math.round(value)} m`;
}

/** Compact grid label in metres. */
export function formatGridLabel(value: number): string {
  if (Math.abs(value) < 1e-9) return '0';
  const abs = Math.abs(value);
  if (abs >= 1000) return `${trimZeros((value / 1000).toFixed(2))} km`;
  return `${Math.round(value)} m`;
}

export function formatDeltaSeconds(value: number): string {
  return `${trimZeros(value.toFixed(1))} s`;
}

export function formatCoordinate(x: number, y: number): string {
  return `E ${formatMeters(x)} · N ${formatMeters(y)}`;
}

export function formatDegrees(value: number): string {
  return `${trimZeros(value.toFixed(1))}°`;
}

export function formatSpeed(mps: number): string {
  return `${trimZeros(mps.toFixed(1))} m/s`;
}

/** Clip text to at most `max` characters on a word boundary. */
export function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > max * 0.6 ? space : max).trimEnd()}…`;
}

/** "US Airways flight 1549" -> "US1549" style short id (best effort). */
export function shortCaseId(caseId: string): string {
  return caseId.length > 18 ? `${caseId.slice(0, 16)}…` : caseId;
}

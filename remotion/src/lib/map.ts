/** Geometry helpers for the SVG reconstruction canvas (mirrors web/src/lib/map.ts). */

export interface Bounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Smallest "nice" number (1/2/2.5/5 x 10^n) >= raw. */
export function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  const nice = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10;
  return nice * power;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Build an SVG path string from already-projected points. */
export function polylinePath(points: Array<{ x: number; y: number }>): string {
  if (!points.length) return '';
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${round2(point.x)} ${round2(point.y)}`)
    .join(' ');
}

/** Values at multiples of step within [min, max]. */
export function stepsBetween(min: number, max: number, step: number): number[] {
  if (!(step > 0) || max < min) return [];
  const values: number[] = [];
  const start = Math.ceil(min / step) * step;
  for (let value = start; value <= max + step * 1e-9; value += step) {
    values.push(Math.round(value * 1e6) / 1e6);
  }
  return values;
}

/** Arrow head polygon points for a segment ending at (x, y) with screen angle. */
export function arrowHeadPoints(x: number, y: number, angle: number, size: number): string {
  const spread = (150 * Math.PI) / 180;
  const p1x = x + Math.cos(angle + spread) * size;
  const p1y = y + Math.sin(angle + spread) * size;
  const p2x = x + Math.cos(angle - spread) * size;
  const p2y = y + Math.sin(angle - spread) * size;
  return `${round2(x)},${round2(y)} ${round2(p1x)},${round2(p1y)} ${round2(p2x)},${round2(p2y)}`;
}

/** Smoothstep easing used for camera moves. */
export function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Geometry helpers for the SVG reconstruction canvas. */

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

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

/** Zoom around an anchor point, preserving the view's aspect ratio. */
export function zoomAt(view: ViewBox, anchor: { x: number; y: number }, factor: number, minW: number, maxW: number): ViewBox {
  const w = clamp(view.w * factor, minW, maxW);
  const scale = w / view.w;
  return {
    x: anchor.x - (anchor.x - view.x) * scale,
    y: anchor.y - (anchor.y - view.y) * scale,
    w,
    h: view.h * scale,
  };
}

/** Keep at least half of the viewport overlapping the map. */
export function clampView(view: ViewBox, bounds: Bounds2D): ViewBox {
  return {
    ...view,
    x: clamp(view.x, bounds.minX - view.w * 0.5, bounds.maxX - view.w * 0.5),
    y: clamp(view.y, bounds.minY - view.h * 0.5, bounds.maxY - view.h * 0.5),
  };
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
export function arrowHeadPoints(
  x: number,
  y: number,
  angle: number,
  size: number,
): string {
  const spread = (150 * Math.PI) / 180;
  const p1x = x + Math.cos(angle + spread) * size;
  const p1y = y + Math.sin(angle + spread) * size;
  const p2x = x + Math.cos(angle - spread) * size;
  const p2y = y + Math.sin(angle - spread) * size;
  return `${round2(x)},${round2(y)} ${round2(p1x)},${round2(p1y)} ${round2(p2x)},${round2(p2y)}`;
}

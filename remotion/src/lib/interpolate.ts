/**
 * Scalar / angular interpolation shared by entity and track sampling.
 * Ported from web/src/lib/interpolate.ts so the exhibit moves exactly like the
 * interactive reconstruction.
 */

export interface Pose {
  x: number;
  y: number;
  z?: number | null;
  heading: number;
  tilt?: number | null;
  speed?: number | null;
}

export interface PosePoint extends Pose {
  t: number;
}

export interface Sample<T> {
  a: T;
  b: T;
  f: number;
}

export function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

/** Shortest-path interpolation between compass headings. */
export function lerpAngle(a: number, b: number, f: number): number {
  const delta = ((b - a + 540) % 360) - 180;
  return (a + delta * f + 360) % 360;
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

/** Locate the bracketing pair around t in a time-sorted list. */
export function sample<T extends { t: number }>(points: T[], t: number): Sample<T> | null {
  if (!points.length) return null;
  if (points.length === 1 || t <= points[0].t) {
    return { a: points[0], b: points[0], f: 0 };
  }
  const last = points[points.length - 1];
  if (t >= last.t) return { a: last, b: last, f: 0 };

  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  const span = b.t - a.t;
  return { a, b, f: span > 0 ? (t - a.t) / span : 0 };
}

/** Interpolated pose along a sorted set of pose points. */
export function poseAt(points: PosePoint[], t: number): Pose | null {
  const s = sample(points, t);
  if (!s) return null;
  return {
    x: lerp(s.a.x, s.b.x, s.f),
    y: lerp(s.a.y, s.b.y, s.f),
    z: lerpNullable(s.a.z, s.b.z, s.f),
    heading: lerpAngle(s.a.heading, s.b.heading, s.f),
    tilt: lerpNullable(s.a.tilt, s.b.tilt, s.f),
    speed: lerpNullable(s.a.speed, s.b.speed, s.f),
  };
}

/**
 * Adaptive time compression for the reconstruction scene.
 *
 * A 6-minute incident cannot be shown linearly in ~27 seconds without the
 * dense parts flying past. Each segment between event times gets a weight of
 * sqrt(delta), so long quiet legs are compressed hard while rapid exchanges
 * are given room to breathe. The mapping is continuous and piecewise linear.
 */

export interface WarpSegment {
  start: number;
  end: number;
  frameStart: number;
  frameEnd: number;
}

export interface TimeWarp {
  segments: WarpSegment[];
  minTime: number;
  maxTime: number;
  playFrames: number;
  timeAtFrame: (frame: number) => number;
  frameForTime: (time: number) => number;
  /** Average seconds of incident per second of video. */
  compression: number;
}

export function buildTimeWarp(times: number[], playFrames: number, fps: number): TimeWarp {
  const sorted = [...new Set(times.filter((value) => Number.isFinite(value)))].sort((a, b) => a - b);
  const minTime = sorted[0] ?? 0;
  const maxTime = sorted[sorted.length - 1] ?? minTime;
  const segments: WarpSegment[] = [];

  const spans: Array<{ start: number; end: number; weight: number }> = [];
  let totalWeight = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    const dt = sorted[i] - sorted[i - 1];
    if (dt <= 0) continue;
    const weight = Math.sqrt(dt);
    spans.push({ start: sorted[i - 1], end: sorted[i], weight });
    totalWeight += weight;
  }

  let cursor = 0;
  for (const span of spans) {
    const frames = totalWeight > 0 ? (span.weight / totalWeight) * playFrames : 0;
    segments.push({
      start: span.start,
      end: span.end,
      frameStart: cursor,
      frameEnd: cursor + frames,
    });
    cursor += frames;
  }

  const timeAtFrame = (frame: number): number => {
    if (!segments.length) return minTime;
    if (frame <= 0) return minTime;
    if (frame >= playFrames) return maxTime;
    for (const segment of segments) {
      if (frame <= segment.frameEnd) {
        const span = segment.frameEnd - segment.frameStart;
        const f = span > 0 ? (frame - segment.frameStart) / span : 0;
        return segment.start + (segment.end - segment.start) * f;
      }
    }
    return maxTime;
  };

  const frameForTime = (time: number): number => {
    if (!segments.length) return 0;
    if (time <= minTime) return 0;
    if (time >= maxTime) return playFrames;
    for (const segment of segments) {
      if (time <= segment.end) {
        const span = segment.end - segment.start;
        const f = span > 0 ? (time - segment.start) / span : 0;
        return segment.frameStart + (segment.frameEnd - segment.frameStart) * f;
      }
    }
    return playFrames;
  };

  return {
    segments,
    minTime,
    maxTime,
    playFrames,
    timeAtFrame,
    frameForTime,
    compression: playFrames > 0 && maxTime > minTime ? (maxTime - minTime) / (playFrames / fps) : 1,
  };
}

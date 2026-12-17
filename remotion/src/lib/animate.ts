/** Small frame-driven animation helpers shared by the exhibit cards. */

import type { CSSProperties } from 'react';
import { Easing, interpolate } from 'remotion';

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Eased 0→1 entrance starting at `delay` frames. */
export function enter(frame: number, delay: number, duration = 18): number {
  return interpolate(frame, [delay, delay + duration], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
}

/** 1→0 fade over the last `length` frames of a sequence. */
export function exitFade(frame: number, durationInFrames: number, length = 12): number {
  return interpolate(frame, [durationInFrames - length, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
}

/** Opacity + translateY entrance. */
export function rise(progress: number, distance = 24): CSSProperties {
  return {
    opacity: progress,
    transform: `translateY(${(1 - progress) * distance}px)`,
  };
}

/** Linear frame progress across a window, clamped to 0..1. */
export function progress(frame: number, start: number, end: number): number {
  return clamp01((frame - start) / Math.max(1, end - start));
}

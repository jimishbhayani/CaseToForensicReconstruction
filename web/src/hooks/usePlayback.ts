import { useCallback, useEffect, useRef, useState } from 'react';

/** requestAnimationFrame playback clock with speed control and seeking. */
export function usePlayback(duration: number) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const timeRef = useRef(0);
  const durationRef = useRef(duration);
  durationRef.current = duration;

  const seek = useCallback(
    (value: number) => {
      const clamped = Math.min(Math.max(value, 0), durationRef.current);
      timeRef.current = clamped;
      setTime(clamped);
    },
    [],
  );

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const next = Math.min(durationRef.current, timeRef.current + dt * speed);
      timeRef.current = next;
      setTime(next);
      if (next >= durationRef.current) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  // A new scene may be shorter than the old playhead.
  useEffect(() => {
    if (timeRef.current > duration) {
      timeRef.current = duration;
      setTime(duration);
    }
  }, [duration]);

  const toggle = useCallback(() => {
    if (!playing && timeRef.current >= durationRef.current) {
      timeRef.current = 0;
      setTime(0);
    }
    setPlaying((value) => !value);
  }, [playing]);

  const reset = useCallback(() => {
    setPlaying(false);
    timeRef.current = 0;
    setTime(0);
  }, []);

  const step = useCallback(
    (delta: number) => {
      setPlaying(false);
      const next = Math.min(Math.max(timeRef.current + delta, 0), durationRef.current);
      timeRef.current = next;
      setTime(next);
    },
    [],
  );

  return { time, playing, speed, setSpeed, seek, reset, toggle, step, setPlaying };
}

export type Playback = ReturnType<typeof usePlayback>;

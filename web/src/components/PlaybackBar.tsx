import type { Contradiction } from '../types';
import { formatDuration } from '../lib/format';
import type { TimedEvent } from '../lib/timeline';

interface ForensicTick {
  id: string;
  t: number;
  label: string;
  eventId?: string;
}

interface PlaybackBarProps {
  time: number;
  duration: number;
  playing: boolean;
  speed: number;
  events: TimedEvent[];
  contradictions: Contradiction[];
  eventTimes: Map<string, number>;
  forensicTicks?: ForensicTick[];
  onToggle: () => void;
  onReset: () => void;
  onSpeed: (speed: number) => void;
  onSeek: (time: number, eventId?: string) => void;
}

const SPEEDS = [1, 2, 5, 20];

export function PlaybackBar({
  time,
  duration,
  playing,
  speed,
  events,
  contradictions,
  eventTimes,
  forensicTicks,
  onToggle,
  onReset,
  onSpeed,
  onSeek,
}: PlaybackBarProps) {
  const pct = (value: number) => (duration > 0 ? Math.min(100, Math.max(0, (value / duration) * 100)) : 0);

  return (
    <div className="playback">
      <div className="transport">
        <button type="button" className="transport-btn" onClick={onReset} title="Reset to start">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M3 8a5 5 0 1 0 1.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M3 2.5V6h3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
        <button type="button" className="transport-btn play" onClick={onToggle} title={playing ? 'Pause' : 'Play'}>
          {playing ? (
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <rect x="4" y="3" width="3" height="10" fill="currentColor" />
              <rect x="9" y="3" width="3" height="10" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M5 3l8 5-8 5Z" fill="currentColor" />
            </svg>
          )}
        </button>
        <div className="time-readout">
          <strong>{formatDuration(time)}</strong>
          <span>/ {formatDuration(duration)}</span>
        </div>
      </div>

      <div className="scrubber">
        <div className="scrubber-rail" />
        <div className="scrubber-fill" style={{ width: `${pct(time)}%` }} />
        {events.map(({ event, t }) => (
          <button
            key={event.id}
            type="button"
            className="scrubber-tick event"
            style={{ left: `${pct(t)}%` }}
            title={`${formatDuration(t)} · ${event.id} · ${event.kind}`}
            onClick={() => onSeek(t, event.id)}
            aria-label={`Seek to ${event.id}`}
          />
        ))}
        {forensicTicks?.map((tick) => (
          <button
            key={tick.id}
            type="button"
            className="scrubber-tick forensic"
            style={{ left: `${pct(tick.t)}%` }}
            title={`${formatDuration(tick.t)} · ${tick.label}`}
            onClick={() => onSeek(tick.t, tick.eventId)}
            aria-label={`Seek to forensic step ${tick.label}`}
          />
        ))}
        {contradictions.map((contradiction) => {
          const eventId = contradiction.event_ids[0];
          const t = eventId ? eventTimes.get(eventId) : undefined;
          if (t == null) return null;
          return (
            <button
              key={contradiction.id}
              type="button"
              className="scrubber-tick contradiction"
              style={{ left: `${pct(t)}%` }}
              title={`${formatDuration(t)} · ${contradiction.topic}`}
              onClick={() => onSeek(t, eventId)}
              aria-label={`Seek to contradiction ${contradiction.topic}`}
            />
          );
        })}
        <input
          type="range"
          min={0}
          max={Math.max(duration, 0.1)}
          step={0.1}
          value={Math.min(time, duration)}
          onChange={(event) => onSeek(Number(event.target.value))}
          aria-label="Timeline scrubber"
        />
      </div>

      <div className="speed-group" role="group" aria-label="Playback speed">
        {SPEEDS.map((value) => (
          <button
            key={value}
            type="button"
            className={`speed-btn${speed === value ? ' on' : ''}`}
            onClick={() => onSpeed(value)}
          >
            {value}×
          </button>
        ))}
      </div>
    </div>
  );
}

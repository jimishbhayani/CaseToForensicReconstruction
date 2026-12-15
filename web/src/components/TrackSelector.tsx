import type { NarrativeTrack } from '../types';
import { trackColor } from '../lib/colors';

interface TrackSelectorProps {
  tracks: NarrativeTrack[];
  visibleTrackIds: Set<string>;
  onToggle: (trackId: string) => void;
  onSetAll: (visible: boolean) => void;
}

export function TrackSelector({ tracks, visibleTrackIds, onToggle, onSetAll }: TrackSelectorProps) {
  if (!tracks.length) return null;

  return (
    <div className="track-selector">
      <div className="track-selector-head">
        <span className="panel-label">Narrative tracks</span>
        <div className="track-selector-actions">
          <button type="button" onClick={() => onSetAll(true)}>
            All
          </button>
          <span aria-hidden="true">/</span>
          <button type="button" onClick={() => onSetAll(false)}>
            None
          </button>
        </div>
      </div>
      <div className="track-chips">
        {tracks.map((track) => {
          const visible = visibleTrackIds.has(track.id);
          const color = trackColor(track.account_type);
          return (
            <button
              key={track.id}
              type="button"
              className={`track-chip${visible ? ' on' : ''}`}
              onClick={() => onToggle(track.id)}
              title={`${track.label} · ${track.source_name} · confidence ${Math.round(track.confidence * 100)}%`}
              aria-pressed={visible}
            >
              <span className="track-dot" style={{ background: color, boxShadow: visible ? `0 0 6px ${color}` : 'none' }} />
              <span className="track-type" style={{ color }}>
                {track.account_type}
              </span>
              <span className="track-label">{track.label}</span>
              <span className="track-confidence">{Math.round(track.confidence * 100)}%</span>
              <span className="track-eye" aria-hidden="true">
                {visible ? '◉' : '○'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

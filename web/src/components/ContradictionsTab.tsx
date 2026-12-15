import type { Contradiction, SceneGraph } from '../types';
import { severityColor, trackColor } from '../lib/colors';
import { formatDeltaSeconds, formatElapsed, formatMeters } from '../lib/format';
import { EvidenceList } from './EvidenceQuote';

interface ContradictionsTabProps {
  scene: SceneGraph;
  contradictions: Contradiction[];
  eventTimes: Map<string, number>;
  onSeek: (time: number, eventId?: string) => void;
}

export function ContradictionsTab({ scene, contradictions, eventTimes, onSeek }: ContradictionsTabProps) {
  const tracks = new Map(scene.narrative_tracks.map((track) => [track.id, track]));
  const events = new Map(scene.timeline_events.map((event) => [event.id, event]));

  if (!contradictions.length) {
    return <EmptyState label="No contradictions recorded for this case." />;
  }

  return (
    <div className="contradictions-tab">
      <div className="tab-intro">
        <span className="panel-label">Competing accounts</span>
        <span className="tab-intro-meta">{contradictions.length} contradictions</span>
      </div>
      {contradictions.map((contradiction) => {
        const color = severityColor(contradiction.severity);
        const firstEventId = contradiction.event_ids[0];
        const firstTime = firstEventId ? eventTimes.get(firstEventId) : undefined;
        return (
          <article
            key={contradiction.id}
            className="contradiction-card"
            style={{ borderLeftColor: color }}
            role="button"
            tabIndex={0}
            onClick={() => {
              if (firstTime != null) onSeek(firstTime, firstEventId);
            }}
            onKeyDown={(keyEvent) => {
              if ((keyEvent.key === 'Enter' || keyEvent.key === ' ') && firstTime != null) {
                keyEvent.preventDefault();
                onSeek(firstTime, firstEventId);
              }
            }}
          >
            <div className="contradiction-top">
              <span className="severity-badge" style={{ color, borderColor: `${color}66`, background: `${color}14` }}>
                {contradiction.severity}
              </span>
              <h3 className="contradiction-topic">{contradiction.topic}</h3>
            </div>
            <p className="contradiction-desc">{contradiction.description}</p>

            <div className="metric-row">
              {contradiction.discrepancy_time_s != null && (
                <span className="metric">
                  <span className="metric-label">Δ TIME</span>
                  <span className="metric-value">{formatDeltaSeconds(contradiction.discrepancy_time_s)}</span>
                </span>
              )}
              {contradiction.discrepancy_distance_m != null && (
                <span className="metric">
                  <span className="metric-label">Δ DIST</span>
                  <span className="metric-value">{formatMeters(contradiction.discrepancy_distance_m)}</span>
                </span>
              )}
              {firstEventId && (
                <span className="metric">
                  <span className="metric-label">ANCHOR</span>
                  <span className="metric-value">
                    {firstEventId}
                    {firstTime != null ? ` · ${formatElapsed(firstTime)}` : ''}
                  </span>
                </span>
              )}
            </div>

            <div className="contradiction-tracks">
              {contradiction.track_ids.map((trackId) => {
                const track = tracks.get(trackId);
                const trackHex = track ? trackColor(track.account_type) : '#8fa3b3';
                return (
                  <span key={trackId} className="track-badge" style={{ color: trackHex, borderColor: `${trackHex}55` }}>
                    <span className="track-dot" style={{ background: trackHex }} />
                    {track?.label ?? trackId}
                    {track && <em>{track.account_type}</em>}
                  </span>
                );
              })}
            </div>

            {contradiction.resolution && (
              <div className="resolution">
                <span className="resolution-label">Resolution</span>
                <p>{contradiction.resolution}</p>
              </div>
            )}

            {contradiction.event_ids.length > 0 && (
              <div className="linked-events">
                {contradiction.event_ids.map((eventId) => {
                  const event = events.get(eventId);
                  const t = eventTimes.get(eventId);
                  return (
                    <button
                      key={eventId}
                      type="button"
                      className="linked-event"
                      onClick={(clickEvent) => {
                        clickEvent.stopPropagation();
                        if (t != null) onSeek(t, eventId);
                      }}
                    >
                      → {eventId}
                      {t != null ? ` · ${formatElapsed(t)}` : ''}
                      {event ? ` · ${event.kind}` : ''}
                    </button>
                  );
                })}
              </div>
            )}

            <EvidenceList citations={contradiction.evidence} />
          </article>
        );
      })}
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="empty-state">
      <span className="empty-glyph" aria-hidden="true">
        ∅
      </span>
      <p>{label}</p>
    </div>
  );
}

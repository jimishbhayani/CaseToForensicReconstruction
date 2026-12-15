import type { SceneGraph } from '../types';
import type { TimedEvent } from '../lib/timeline';
import { eventColor } from '../lib/colors';
import { formatElapsed, formatMeters, formatSpeed } from '../lib/format';
import { EvidenceList } from './EvidenceQuote';

interface TimelineTabProps {
  scene: SceneGraph;
  events: TimedEvent[];
  activeEventId: string | null;
  onSeek: (time: number, eventId?: string) => void;
}

export function TimelineTab({ scene, events, activeEventId, onSeek }: TimelineTabProps) {
  const landmarks = new Map(scene.landmarks.map((landmark) => [landmark.id, landmark]));

  return (
    <div className="timeline-tab">
      <div className="tab-intro">
        <span className="panel-label">Event log</span>
        <span className="tab-intro-meta">{events.length} parsed events · click to seek</span>
      </div>
      {events.map(({ event, t }) => {
        const color = eventColor(event.kind);
        const landmark = event.landmark_id ? landmarks.get(event.landmark_id) : undefined;
        return (
          <article
            key={event.id}
            className={`event-card${activeEventId === event.id ? ' active' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => onSeek(t, event.id)}
            onKeyDown={(keyEvent) => {
              if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
                keyEvent.preventDefault();
                onSeek(t, event.id);
              }
            }}
          >
            <div className="event-card-top">
              <span className="event-kind" style={{ color, borderColor: `${color}55`, background: `${color}12` }}>
                {event.kind.replace(/_/g, ' ')}
              </span>
              <span className="event-clock">{event.time}</span>
              <span className="event-elapsed">{formatElapsed(t)}</span>
            </div>
            {event.description && <p className="event-desc">{event.description}</p>}
            <div className="event-meta">
              <span>
                POS {formatMeters(event.x)} E · {formatMeters(event.y)} N
              </span>
              {event.z != null && <span>ALT {Math.round(event.z)} m</span>}
              <span>HDG {Math.round(event.heading_deg)}°</span>
              {event.tilt_deg != null && event.tilt_deg !== 0 && <span>TILT {event.tilt_deg.toFixed(1)}°</span>}
              {event.speed_mps != null && <span>SPD {formatSpeed(event.speed_mps)}</span>}
              {landmark && <span>LM {landmark.name}</span>}
              {event.sightlines.length > 0 && (
                <span>
                  {event.sightlines.length} sightline{event.sightlines.length === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <EvidenceList citations={event.evidence} />
          </article>
        );
      })}
    </div>
  );
}

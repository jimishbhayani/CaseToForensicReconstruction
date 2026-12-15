import type { SceneGraph, VerifyReport } from '../types';
import type { ForensicState } from '../lib/forensicInterp';
import { firstFloodPoint, forensicKeyPoints } from '../lib/forensicInterp';
import { formatDuration, formatPercent, truncate } from '../lib/format';
import { normalizeStatus, verifyResultMap } from '../lib/verify';
import { EvidenceList } from './EvidenceQuote';

interface ForensicTabProps {
  scene: SceneGraph;
  state: ForensicState;
  verify: VerifyReport | null;
  onSeek: (time: number, eventId?: string) => void;
}

/** Inspector view for the active forensic keyframe: telemetry, citations, disputes. */
export function ForensicTab({ scene, state, verify, onSeek }: ForensicTabProps) {
  const replay = scene.forensic_replay;
  const profile = replay?.profile;
  const points = replay ? forensicKeyPoints(replay) : [];
  const results = verifyResultMap(verify);
  const evidenceResult = results.get(`forensic_replay.keyframes[${state.index}].evidence[0]`);
  const status = normalizeStatus(evidenceResult?.status);
  const verified = status === 'verified_exact' || status === 'verified_normalized';
  const statusTone = verified ? 'good' : status === 'missing' ? 'dim' : 'warn';

  const relevantContradictions = scene.contradictions.filter(
    (item) => state.eventId != null && item.event_ids.includes(state.eventId),
  );
  const flooded = new Set(state.flooded_compartments);

  return (
    <div className="forensic-tab" data-testid="forensic-tab">
      <div className="tab-intro">
        <span className="panel-label">Forensic step</span>
        <span className="tab-intro-meta">
          {state.index + 1} / {points.length} · {formatDuration(state.t)} elapsed
        </span>
      </div>

      <section className="forensic-step-card">
        <div className="forensic-step-card-head">
          <span className="forensic-step-clock">{state.clockLabel}</span>
          <span className={`forensic-status forensic-status-${statusTone}`}>
            {verified ? '✓ VERIFIED' : status === 'missing' ? '? UNVERIFIED' : '! MISMATCH'}
          </span>
        </div>
        <div className="forensic-step-title">{state.label}</div>
        {state.note && <p className="forensic-step-note">{state.note}</p>}
        <div className="forensic-facts">
          <span>HULL {state.hull_state.toUpperCase()}</span>
          <span>PITCH {state.pitch_deg.toFixed(1)}°</span>
          <span>ROLL {state.roll_deg.toFixed(1)}°</span>
          <span>ALT {state.altitude_m.toFixed(0)} m</span>
          <span>LIGHTS {state.lights_on ? 'ON' : 'OUT'}</span>
          <span>FLOOD {formatPercent(state.flood_level_frac, 0)}</span>
          <span>LIFEBOATS {Math.floor(state.lifeboats_launched)}</span>
          {state.eventId && (
            <button type="button" className="forensic-fact-link" onClick={() => onSeek(state.t, state.eventId ?? undefined)}>
              → {state.eventId}
            </button>
          )}
        </div>
      </section>

      {state.alt_track_hull_state && (
        <section className="forensic-dispute">
          <div className="forensic-dispute-head">
            <span>COMPETING ACCOUNT</span>
            <span className="forensic-dispute-state">{state.alt_track_hull_state.toUpperCase()}</span>
          </div>
          <div className="forensic-dispute-body">
            The competing account describes the hull as <b>{state.alt_track_hull_state}</b> while this reconstruction shows it as{' '}
            <b>{state.hull_state}</b>.
          </div>
          {state.alt_track_label && <div className="forensic-dispute-source">{state.alt_track_label}</div>}
          <div className="forensic-dispute-hint">Dashed cyan ghost in Stage B · toggle Primary / Compare above the stages</div>
        </section>
      )}

      {relevantContradictions.map((item) => (
        <section key={item.id} className="forensic-contradiction">
          <div className="forensic-contradiction-head">
            <span>⚠ CONTRADICTION · {item.severity.toUpperCase()}</span>
            <button type="button" onClick={() => onSeek(state.t, state.eventId ?? undefined)}>
              SEEK
            </button>
          </div>
          <div className="forensic-contradiction-topic">{item.topic}</div>
          <p className="forensic-contradiction-desc">{truncate(item.description, 220)}</p>
        </section>
      ))}

      <section className="forensic-evidence">
        <div className="forensic-section-label">EVIDENCE · THIS STEP</div>
        <EvidenceList citations={state.evidence} />
        {state.evidence.length === 0 && <div className="empty-state compact">No citation recorded for this step.</div>}
      </section>

      {profile && (
        <section className="forensic-compartments">
          <div className="forensic-section-label">
            COMPARTMENTS · {flooded.size}/{profile.compartments.length} FLOODED
          </div>
          <div className="compartment-table">
            {profile.compartments.map((compartment) => {
              const fill = state.compartment_fill[compartment.id] ?? 0;
              const isFlooded = flooded.has(compartment.id);
              return (
                <button
                  key={compartment.id}
                  type="button"
                  className={`compartment-row${isFlooded ? ' flooded' : ''}`}
                  title={compartment.label}
                  onClick={() => {
                    const point = firstFloodPoint(replay!, compartment.id);
                    if (point) onSeek(point.t, point.event_id ?? undefined);
                  }}
                >
                  <span className="compartment-row-id">{compartment.id}</span>
                  <span className="compartment-row-name">{compartment.name}</span>
                  <span className="compartment-row-fill">{formatPercent(fill, 0)}</span>
                  <span className="compartment-row-bar">
                    <span style={{ width: `${Math.min(100, fill * 100)}%` }} />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="forensic-keyframes">
        <div className="forensic-section-label">KEYFRAMES</div>
        {points.map((point) => (
          <button
            key={`${point.index}-${point.t}`}
            type="button"
            className={`forensic-keyframe-row${point.index === state.index ? ' active' : ''}`}
            onClick={() => onSeek(point.t, point.event_id ?? undefined)}
          >
            <span className="forensic-keyframe-dot" />
            <span className="forensic-keyframe-time">{point.time}</span>
            <span className="forensic-keyframe-label">{point.label}</span>
            <span className="forensic-keyframe-state">{point.hull_state ?? 'intact'}</span>
          </button>
        ))}
      </section>
    </div>
  );
}

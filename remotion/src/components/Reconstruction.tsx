import { useMemo } from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS, eventColor, severityColor, trackColor } from '../theme';
import type { Contradiction, SceneGraph, VerifyReport } from '../lib/types';
import { formatDuration, formatElapsed, formatPercent, truncate } from '../lib/format';
import { poseAt } from '../lib/interpolate';
import { clamp } from '../lib/map';
import { activeEventAt, clockAt, entityPosePoints, sceneDuration, timedEvents, trackPosePoints, trackTimes } from '../lib/timeline';
import { buildTimeWarp } from '../lib/timewarp';
import { eventEvidenceResult, verificationRate, verifyResultMap, type VerifyStatus, normalizeStatus } from '../lib/verify';
import { MapPanel } from './MapPanel';
import { ForensicStage } from './ForensicStage';
import { Chip, Kicker, Panel, ProgressBar, SectionLabel } from './ui';

const HEADER_H = 92;
const MARGIN = 40;
const GAP = 20;
const MAP_W = 1080;
const SIDE_W = 1920 - MARGIN * 2 - MAP_W - GAP;
const BODY_H = 728;
const TICKER_H = 196;

interface TimedContradiction extends Contradiction {
  t: number;
  surfacedFrame: number;
}

interface ReconstructionProps {
  scene: SceneGraph;
  verify?: VerifyReport | null;
  durationInFrames: number;
}

/**
 * Routes to the dual-stage forensic replay when the scene carries keyframes;
 * otherwise falls back to the original tactical map reconstruction.
 */
export const Reconstruction: React.FC<ReconstructionProps> = (props) => {
  const replay = props.scene.forensic_replay;
  if (replay && (replay.keyframes?.length ?? 0) > 0) {
    return <ForensicStage scene={props.scene} verify={props.verify} durationInFrames={props.durationInFrames} />;
  }
  return <LegacyReconstruction {...props} />;
};

const LegacyReconstruction: React.FC<ReconstructionProps> = ({ scene, verify, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const events = useMemo(() => timedEvents(scene), [scene]);
  const maxT = useMemo(() => sceneDuration(scene), [scene]);
  const entityPoints = useMemo(() => entityPosePoints(scene), [scene]);

  const intro = 18;
  const outro = 32;
  const playFrames = Math.max(1, durationInFrames - intro - outro);

  const warp = useMemo(() => {
    const times = [
      0,
      maxT,
      ...events.map((item) => item.t),
      ...scene.narrative_tracks.flatMap((track) => trackTimes(track)),
    ];
    return buildTimeWarp(times, playFrames, fps);
  }, [events, maxT, playFrames, fps, scene.narrative_tracks]);

  const localFrame = clamp(frame - intro, 0, playFrames);
  const simTime = warp.timeAtFrame(localFrame);

  const lagTime = warp.timeAtFrame(Math.max(0, localFrame - 9));
  const activeAtLag = activeEventAt(events, lagTime);
  const focusEntityId = activeAtLag?.event.entity_id ?? scene.entities[0]?.id;
  const focusPoints = focusEntityId ? entityPoints.get(focusEntityId) : undefined;
  const focusPose = focusPoints ? poseAt(focusPoints, lagTime) : null;
  const focus = focusPose
    ? { x: focusPose.x, y: focusPose.y }
    : activeAtLag
      ? { x: activeAtLag.event.x, y: activeAtLag.event.y }
      : null;

  const active = activeEventAt(events, simTime);
  const activeIndex = active ? events.findIndex((item) => item.event.id === active.event.id) : -1;
  const nextT = activeIndex >= 0 && events[activeIndex + 1] ? events[activeIndex + 1].t : maxT;
  const activeStartFrame = active ? intro + warp.frameForTime(active.t) : 0;
  const activeAge = active ? frame - activeStartFrame : 0;
  const clock = clockAt(events, simTime);
  const rate = verificationRate(verify);
  const verifyResults = useMemo(() => verifyResultMap(verify), [verify]);
  const contradictionEventIds = useMemo(
    () => new Set(scene.contradictions.flatMap((item) => item.event_ids)),
    [scene.contradictions],
  );

  const contradictions = useMemo<TimedContradiction[]>(() => {
    const eventById = new Map(events.map((item) => [item.event.id, item]));
    return scene.contradictions
      .map((contradiction) => {
        const times = contradiction.event_ids
          .map((id) => eventById.get(id)?.t)
          .filter((value): value is number => value != null);
        const t = times.length ? Math.min(...times) : 0;
        return { ...contradiction, t, surfacedFrame: intro + warp.frameForTime(t) };
      })
      .sort((a, b) => a.t - b.t);
  }, [scene.contradictions, events, warp, intro]);

  const surfaced = contradictions.filter((item) => simTime + 1e-6 >= item.t);
  const banner = [...surfaced].reverse().find((item) => frame - item.surfacedFrame >= 0 && frame - item.surfacedFrame < 120) ?? null;

  const opacity = interpolate(frame, [0, 12, durationInFrames - 16, durationInFrames], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const overall = maxT > 0 ? clamp(simTime / maxT, 0, 1) : 0;

  return (
    <AbsoluteFill style={{ opacity, fontFamily: FONT_SANS }}>
      {/* header */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: HEADER_H,
          padding: `0 ${MARGIN}px`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${COLORS.border}`,
          backgroundColor: 'rgba(4,9,12,0.72)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              backgroundColor: COLORS.red,
              boxShadow: `0 0 12px ${COLORS.red}`,
            }}
          />
          <span style={{ fontFamily: FONT_MONO, fontSize: 17, letterSpacing: 3, fontWeight: 700, color: COLORS.white }}>
            FORENSIC RECONSTRUCTION
          </span>
          <span style={{ width: 1, height: 22, backgroundColor: COLORS.border }} />
          <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 1.6, color: COLORS.textDim }}>
            {scene.case_meta.case_id} · {truncate(scene.case_meta.title, 74)}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 26 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Chip color={COLORS.cyan}>{events.length} EVENTS</Chip>
            <Chip color={COLORS.red}>{contradictions.length} CONTRADICTIONS</Chip>
            {rate != null && <Chip color={COLORS.green}>{formatPercent(rate)} VERIFIED</Chip>}
          </div>
          <div style={{ textAlign: 'right', minWidth: 260 }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 34, fontWeight: 700, letterSpacing: 1, color: COLORS.white, lineHeight: 1 }}>
              {clock}
            </div>
            <div style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.6, color: COLORS.textDim, marginTop: 5 }}>
              {formatElapsed(simTime)} · ADAPTIVE TIME ×{warp.compression.toFixed(1)}
            </div>
          </div>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: -1 }}>
          <ProgressBar value={overall} color={COLORS.cyan} height={2} track="transparent" />
        </div>
      </div>

      {/* map */}
      <div style={{ position: 'absolute', left: MARGIN, top: HEADER_H + 22, width: MAP_W, height: BODY_H }}>
        <MapPanel
          scene={scene}
          simTime={simTime}
          frame={frame}
          width={MAP_W}
          height={BODY_H}
          focus={focus}
          contradictionEventIds={contradictionEventIds}
        />
        {banner && <ContradictionCallout contradiction={banner} age={frame - banner.surfacedFrame} />}
      </div>

      {/* sidebar */}
      <div style={{ position: 'absolute', left: MARGIN + MAP_W + GAP, top: HEADER_H + 22, width: SIDE_W, height: BODY_H }}>
        <Panel style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
          <TracksSection scene={scene} simTime={simTime} />
          <ActiveEventSection active={active} />
          <AnomalySection contradictions={contradictions} simTime={simTime} frame={frame} />
        </Panel>
      </div>

      {/* ticker */}
      <div style={{ position: 'absolute', left: MARGIN, top: HEADER_H + 22 + BODY_H + 22, width: 1920 - MARGIN * 2, height: TICKER_H }}>
        <QuoteTicker
          active={active}
          simTime={simTime}
          nextT={nextT}
          activeAge={activeAge}
          verifyResults={verifyResults}
        />
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ */
/* Sidebar: narrative tracks                                           */
/* ------------------------------------------------------------------ */

function TracksSection({ scene, simTime }: { scene: SceneGraph; simTime: number }) {
  return (
    <div style={{ padding: '15px 18px 12px', flex: 'none' }}>
      <SectionLabel
        right={
          <span style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.4, color: COLORS.textFaint }}>
            {scene.narrative_tracks.length} ACCOUNTS
          </span>
        }
      >
        Narrative tracks
      </SectionLabel>
      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
        {scene.narrative_tracks.length === 0 && (
          <div style={{ fontFamily: FONT_MONO, fontSize: 11, color: COLORS.textFaint, letterSpacing: 1 }}>
            NO NARRATIVE TRACKS IN SCENE
          </div>
        )}
        {scene.narrative_tracks.map((track) => {
          const points = trackPosePoints(track);
          const first = points[0]?.t ?? 0;
          const live = simTime + 1e-6 >= first;
          const color = trackColor(track.account_type);
          return (
            <div key={track.id} style={{ display: 'flex', alignItems: 'center', gap: 11, opacity: live ? 1 : 0.42 }}>
              <div
                style={{
                  width: 8,
                  height: 8,
                  flex: 'none',
                  backgroundColor: color,
                  transform: 'rotate(45deg)',
                  boxShadow: live ? `0 0 8px ${color}88` : 'none',
                }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: COLORS.text,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {track.label}
                </div>
                <div
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 10,
                    letterSpacing: 0.8,
                    color: COLORS.textFaint,
                    textTransform: 'uppercase',
                    marginTop: 2,
                  }}
                >
                  {track.account_type} · {track.source_name}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flex: 'none' }}>
                <div style={{ width: 54, height: 3, backgroundColor: '#122029' }}>
                  <div style={{ width: `${track.confidence * 100}%`, height: '100%', backgroundColor: color }} />
                </div>
                <span style={{ fontFamily: FONT_MONO, fontSize: 10.5, color: COLORS.textDim, width: 34, textAlign: 'right' }}>
                  {Math.round(track.confidence * 100)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sidebar: active event                                              */
/* ------------------------------------------------------------------ */

function ActiveEventSection({ active }: { active: ReturnType<typeof activeEventAt> }) {
  if (!active) return null;
  const color = eventColor(active.event.kind);
  return (
    <div style={{ padding: '12px 18px 14px', borderTop: `1px solid ${COLORS.border}`, flex: 'none' }}>
      <SectionLabel color={color} right={<Chip color={color}>{active.event.time}</Chip>}>
        Active event
      </SectionLabel>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 10 }}>
        <span style={{ fontSize: 20, fontWeight: 700, color, letterSpacing: 0.4, textTransform: 'capitalize' }}>
          {active.event.kind.replaceAll('_', ' ')}
        </span>
        <span style={{ fontFamily: FONT_MONO, fontSize: 11, color: COLORS.textFaint, letterSpacing: 1 }}>
          {active.event.id}
        </span>
      </div>
      <div
        style={{
          fontSize: 12.5,
          lineHeight: 1.4,
          color: COLORS.textDim,
          marginTop: 5,
          height: 36,
          overflow: 'hidden',
        }}
      >
        {active.event.description ?? 'No description recorded.'}
      </div>
      <div style={{ display: 'flex', gap: 16, marginTop: 6, fontFamily: FONT_MONO, fontSize: 10.5, color: COLORS.textFaint }}>
        <span>ENTITY {active.event.entity_id ?? '—'}</span>
        <span>HDG {Math.round(active.event.heading_deg)}°</span>
        <span>SPD {active.event.speed_mps != null ? `${Math.round(active.event.speed_mps)} m/s` : '—'}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sidebar: contradiction feed                                        */
/* ------------------------------------------------------------------ */

function AnomalySection({
  contradictions,
  simTime,
  frame,
}: {
  contradictions: TimedContradiction[];
  simTime: number;
  frame: number;
}) {
  const surfacedCount = contradictions.filter((item) => simTime + 1e-6 >= item.t).length;
  return (
    <div
      style={{
        padding: '12px 18px 14px',
        borderTop: `1px solid ${COLORS.border}`,
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <SectionLabel
        color={COLORS.red}
        right={
          <span style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.2, color: COLORS.textFaint }}>
            {surfacedCount}/{contradictions.length} SURFACED
          </span>
        }
      >
        Contradiction feed
      </SectionLabel>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10, overflow: 'hidden', flex: 1 }}>
        {contradictions.length === 0 && (
          <div style={{ fontFamily: FONT_MONO, fontSize: 11, color: COLORS.textFaint, letterSpacing: 1 }}>
            NO CROSS-ACCOUNT CONTRADICTIONS DETECTED
          </div>
        )}
        {contradictions.map((item) => {
          const isSurfaced = simTime + 1e-6 >= item.t;
          const age = frame - item.surfacedFrame;
          const fresh = isSurfaced && age >= 0 ? Math.max(0, 1 - age / 90) : 0;
          const color = severityColor(item.severity);
          return (
            <div
              key={item.id}
              style={{
                border: `1px solid ${isSurfaced ? `${COLORS.red}55` : COLORS.border}`,
                borderLeft: `3px solid ${isSurfaced ? COLORS.red : COLORS.border}`,
                padding: '7px 10px 8px',
                backgroundColor: isSurfaced ? `rgba(255,90,106,${0.04 + fresh * 0.09})` : 'transparent',
                opacity: isSurfaced ? 1 : 0.38,
                transform: `translateX(${isSurfaced ? (1 - Math.min(1, Math.max(0, age) / 14)) * 26 : -8}px)`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 9.5,
                    letterSpacing: 1.3,
                    color: isSurfaced ? COLORS.red : COLORS.textFaint,
                    fontWeight: 700,
                  }}
                >
                  {isSurfaced ? 'CONTRADICTION DETECTED' : 'AWAITING TIMELINE'}
                </span>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 9,
                    letterSpacing: 1,
                    padding: '1px 6px',
                    color,
                    border: `1px solid ${color}66`,
                    textTransform: 'uppercase',
                  }}
                >
                  {item.severity}
                </span>
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: isSurfaced ? COLORS.text : COLORS.textDim,
                  marginTop: 3,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {item.topic}
              </div>
              {isSurfaced && (
                <div style={{ fontSize: 10.5, lineHeight: 1.3, color: COLORS.textDim, marginTop: 2, height: 27, overflow: 'hidden' }}>
                  {truncate(item.description, 120)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Contradiction callout over the map                                  */
/* ------------------------------------------------------------------ */

function ContradictionCallout({ contradiction, age }: { contradiction: TimedContradiction; age: number }) {
  const enter = interpolate(age, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const exit = interpolate(age, [92, 118], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const opacity = enter * exit;
  const color = severityColor(contradiction.severity);
  const pulse = 0.5 + 0.5 * Math.sin(age * 0.35);

  return (
    <div
      style={{
        position: 'absolute',
        left: 22,
        top: 22,
        width: 560,
        opacity,
        transform: `translateY(${(1 - enter) * -14}px) scale(${0.97 + enter * 0.03})`,
        border: `1px solid ${COLORS.red}`,
        borderLeft: `4px solid ${COLORS.red}`,
        backgroundColor: 'rgba(31,7,11,0.94)',
        boxShadow: `0 0 ${18 + pulse * 16}px rgba(255,90,106,${0.16 + pulse * 0.14}), 0 18px 44px rgba(0,0,0,0.55)`,
        padding: '12px 16px 14px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: 2.2,
              color: COLORS.red,
              textShadow: `0 0 ${6 + pulse * 8}px rgba(255,90,106,0.8)`,
            }}
          >
            ⚠ CONTRADICTION DETECTED
          </span>
        </div>
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 10,
            letterSpacing: 1.4,
            color,
            border: `1px solid ${color}77`,
            padding: '2px 7px',
            textTransform: 'uppercase',
          }}
        >
          {contradiction.severity}
        </span>
      </div>
      <div style={{ fontSize: 17, fontWeight: 700, color: COLORS.white, marginTop: 8 }}>{contradiction.topic}</div>
      <div style={{ fontSize: 12.5, lineHeight: 1.4, color: '#e6b6bc', marginTop: 4, height: 35, overflow: 'hidden' }}>
        {truncate(contradiction.description, 170)}
      </div>
      <div style={{ display: 'flex', gap: 14, marginTop: 8, fontFamily: FONT_MONO, fontSize: 10, color: '#b07f86', letterSpacing: 0.8 }}>
        <span>TRACKS {contradiction.track_ids.join(' · ')}</span>
        {contradiction.discrepancy_time_s != null && <span>ΔT {contradiction.discrepancy_time_s}s</span>}
        {contradiction.discrepancy_distance_m != null && <span>ΔD {contradiction.discrepancy_distance_m}m</span>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Verbatim quote ticker                                              */
/* ------------------------------------------------------------------ */

function QuoteTicker({
  active,
  simTime,
  nextT,
  activeAge,
  verifyResults,
}: {
  active: ReturnType<typeof activeEventAt>;
  simTime: number;
  nextT: number;
  activeAge: number;
  verifyResults: ReturnType<typeof verifyResultMap>;
}) {
  const quote = active?.event.evidence[0];
  const result = active ? eventEvidenceResult(verifyResults, active.index, 0) : null;
  const status: VerifyStatus = result ? normalizeStatus(result.status) : 'missing';
  const verified = status === 'verified_exact' || status === 'verified_normalized';
  const color = verified ? COLORS.green : status === 'loc_mismatch' || status === 'doc_mismatch' ? COLORS.amber : COLORS.textDim;

  const progress = active ? clamp((simTime - active.t) / Math.max(1, nextT - active.t), 0, 1) : 0;
  const quoteOpacity = interpolate(activeAge, [0, 9], [0.25, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <Panel style={{ width: '100%', height: '100%', display: 'flex' }}>
      <div
        style={{
          width: 188,
          flex: 'none',
          borderRight: `1px solid ${COLORS.border}`,
          padding: '18px 18px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <Kicker style={{ fontSize: 11, letterSpacing: 2, color: COLORS.textFaint }}>Verbatim record</Kicker>
          <div
            style={{
              fontFamily: FONT_MONO,
              fontSize: (active?.event.time.length ?? 0) > 12 ? 18 : (active?.event.time.length ?? 0) > 8 ? 21 : 26,
              fontWeight: 700,
              color: COLORS.white,
              marginTop: 8,
              lineHeight: 1.2,
              overflowWrap: 'anywhere',
            }}
          >
            {active?.event.time ?? '--:--'}
          </div>
        </div>
        {active && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Chip color={eventColor(active.event.kind)}>{active.event.kind.replaceAll('_', ' ')}</Chip>
            <span style={{ fontFamily: FONT_MONO, fontSize: 10, color: COLORS.textFaint, letterSpacing: 1 }}>
              {active.event.id}
            </span>
          </div>
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0, padding: '18px 28px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 46, lineHeight: 0.86, color: COLORS.cyan, opacity: 0.5, fontFamily: 'Georgia, serif' }}>“</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              key={active?.event.id}
              style={{
                fontSize: 25,
                lineHeight: 1.36,
                color: COLORS.text,
                fontFamily: FONT_SANS,
                maxHeight: 72,
                overflow: 'hidden',
                opacity: quoteOpacity,
              }}
            >
              {quote ? quote.verbatim_quote : 'No citation recorded for this event.'}
            </div>
            {active?.event.description && (
              <div
                style={{
                  fontSize: 13.5,
                  lineHeight: 1.4,
                  color: COLORS.textDim,
                  marginTop: 8,
                  maxHeight: 38,
                  overflow: 'hidden',
                }}
              >
                {active.event.description}
              </div>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <ProgressBar value={progress} color={COLORS.cyan} height={2} style={{ flex: 1 }} />
          <span style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1.2, color: COLORS.textFaint, whiteSpace: 'nowrap' }}>
            {active ? `${formatDuration(active.t)} → ${formatDuration(nextT)}` : 'END OF TIMELINE'}
          </span>
        </div>
      </div>

      <div
        style={{
          width: 360,
          flex: 'none',
          borderLeft: `1px solid ${COLORS.border}`,
          padding: '20px 22px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 12.5,
              letterSpacing: 0.6,
              color: COLORS.cyan,
              border: `1px solid ${COLORS.cyan}55`,
              backgroundColor: `${COLORS.cyan}12`,
              padding: '4px 9px',
            }}
          >
            [{quote?.doc_id ?? 'NO DOC'} | {quote?.loc ?? '—'}]
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 20,
              height: 20,
              borderRadius: '50%',
              border: `1.5px solid ${color}`,
              color,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {verified ? '✓' : status === 'missing' ? '?' : '!'}
          </span>
          <span style={{ fontFamily: FONT_MONO, fontSize: 13, fontWeight: 700, letterSpacing: 1.6, color }}>
            {verified ? 'VERIFIED' : status === 'loc_mismatch' ? 'LOC MISMATCH' : status === 'doc_mismatch' ? 'DOC MISMATCH' : 'UNVERIFIED'}
          </span>
          <span style={{ fontFamily: FONT_MONO, fontSize: 10.5, color: COLORS.textFaint, letterSpacing: 1 }}>
            {quote?.source_kind?.replaceAll('_', ' ').toUpperCase() ?? ''}
          </span>
        </div>
        <div style={{ fontFamily: FONT_MONO, fontSize: 10.5, letterSpacing: 0.8, color: COLORS.textFaint, lineHeight: 1.4 }}>
          {quote?.witness ? `SOURCE: ${quote.witness}` : `CORPUS ANCHOR: ${quote?.doc_id ?? 'n/a'}`}
          {result?.found_locs && result.found_locs.length > 1 ? ` · ALSO AT ${result.found_locs.slice(1, 3).join(', ')}` : ''}
        </div>
      </div>
    </Panel>
  );
}

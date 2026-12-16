import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';
import type {
  ForensicReplay,
  SceneGraph,
  StructureProfile,
  VerifyReport,
} from '../lib/types';
import {
  forensicCompressedXFrac,
  forensicDuration,
  forensicKeyPoints,
  forensicStateAt,
  forensicTrail,
  resolveHazardLabel,
  type ForensicState,
} from '../lib/forensicInterp';
import { buildTimeWarp } from '../lib/timewarp';
import { clamp, niceStep, smoothstep } from '../lib/map';
import { formatDuration, formatMeters, formatPercent, truncate } from '../lib/format';
import { normalizeStatus, verifyResultMap, verificationRate } from '../lib/verify';
import { MapPanel } from './MapPanel';
import { Chip, Panel, ProgressBar, SectionLabel } from './ui';

const MARGIN = 32;
const GAP = 14;
const HEADER_H = 58;
const TICKER_H = 84;
const LEFT_W = 1168;
const SIDE_W = 1920 - MARGIN * 2 - LEFT_W - GAP;
const BODY_TOP = HEADER_H + GAP;
const BODY_H = 1080 - MARGIN - TICKER_H - GAP - BODY_TOP;
const TOP_H = 492;
const BOTTOM_H = BODY_H - TOP_H - GAP;

const PANEL_HEADER_H = 34;

interface ForensicStageProps {
  scene: SceneGraph;
  verify?: VerifyReport | null;
  durationInFrames: number;
}

/**
 * Dual-stage forensic reconstruction: a top-down close-up encounter view over
 * a longitudinal side-elevation cross-section, with a regional radar, live
 * telemetry and a cinema subtitle ticker.
 */
export const ForensicStage: React.FC<ForensicStageProps> = ({ scene, verify, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const replay = scene.forensic_replay as ForensicReplay;

  const points = useMemo(() => forensicKeyPoints(replay), [replay]);
  const maxT = useMemo(() => forensicDuration(replay), [replay]);
  const intro = 16;
  const outro = 26;
  const playFrames = Math.max(1, durationInFrames - intro - outro);
  const warp = useMemo(
    () => buildTimeWarp(points.map((point) => point.t), playFrames, fps),
    [points, playFrames, fps],
  );
  const localFrame = clamp(frame - intro, 0, playFrames);
  const simTime = warp.timeAtFrame(localFrame);
  const state = useMemo(() => forensicStateAt(replay, simTime), [replay, simTime]);
  const trail = useMemo(() => forensicTrail(replay, simTime), [replay, simTime]);

  const verifyResults = useMemo(() => verifyResultMap(verify), [verify]);
  const contradictionEventIds = useMemo(
    () => new Set(scene.contradictions.flatMap((item) => item.event_ids)),
    [scene.contradictions],
  );
  const rate = verificationRate(verify);
  const overall = maxT > 0 ? clamp((simTime - warp.minTime) / maxT, 0, 1) : 0;
  const opacity = smoothstep(0, 14, frame) * (1 - smoothstep(durationInFrames - 18, durationInFrames, frame));
  const closeBounds = replay.close_bounds_m ?? 500;
  const hazardLabel = useMemo(
    () => resolveHazardLabel(scene, replay.profile, state),
    [scene, replay.profile, state],
  );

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
          backgroundColor: 'rgba(4,9,12,0.78)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              backgroundColor: COLORS.red,
              boxShadow: `0 0 12px ${COLORS.red}`,
            }}
          />
          <span style={{ fontFamily: FONT_MONO, fontSize: 16, letterSpacing: 2.6, fontWeight: 700, color: COLORS.white }}>
            FORENSIC RECONSTRUCTION
          </span>
          <span style={{ width: 1, height: 20, backgroundColor: COLORS.border }} />
          <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1.4, color: COLORS.textDim }}>
            {scene.case_meta.case_id} · {truncate(scene.case_meta.title, 58)}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <Chip color={COLORS.cyan}>{replay.profile.kind.replaceAll('_', ' ').toUpperCase()}</Chip>
          <Chip color={COLORS.amber}>{points.length} KEYFRAMES</Chip>
          {rate != null && <Chip color={COLORS.green}>{formatPercent(rate)} VERIFIED</Chip>}
          <div style={{ textAlign: 'right', minWidth: 190 }}>
            <div style={{ fontFamily: FONT_MONO, fontSize: 25, fontWeight: 700, color: COLORS.white, lineHeight: 1 }}>
              {state.timeLabel}
            </div>
            <div style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1.4, color: COLORS.textDim, marginTop: 4 }}>
              STEP {state.index + 1}/{points.length} · {formatElapsedLabel(simTime)}
            </div>
          </div>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: -1 }}>
          <ProgressBar value={overall} color={COLORS.cyan} height={2} track="transparent" />
        </div>
      </div>

      {/* stage A · top-down close-up */}
      <div style={{ position: 'absolute', left: MARGIN, top: BODY_TOP, width: LEFT_W, height: TOP_H }}>
        <StagePanel
          index="A"
          title="Top-down close-up · encounter view"
          accent={COLORS.cyan}
          right={`${formatMeters(replay.profile.length_m)} STRUCTURE · ${replay.profile.compartments.length} COMPARTMENTS`}
          width={LEFT_W}
          height={TOP_H}
        >
          <TopDownStage
            state={state}
            profile={replay.profile}
            width={LEFT_W}
            height={TOP_H - PANEL_HEADER_H}
            frame={frame}
            closeBounds={closeBounds}
            trail={trail}
            hazardLabel={hazardLabel}
          />
        </StagePanel>
      </div>

      {/* stage B · side elevation */}
      <div style={{ position: 'absolute', left: MARGIN, top: BODY_TOP + TOP_H + GAP, width: LEFT_W, height: BOTTOM_H }}>
        <StagePanel
          index="B"
          title="Longitudinal side-elevation · cross-section"
          accent={COLORS.amber}
          right={`PITCH ${state.pitch_deg.toFixed(1)}° · ROLL ${state.roll_deg.toFixed(1)}°`}
          width={LEFT_W}
          height={BOTTOM_H}
        >
          <SideProfile
            state={state}
            profile={replay.profile}
            replay={replay}
            width={LEFT_W}
            height={BOTTOM_H - PANEL_HEADER_H}
            frame={frame}
            hazardLabel={hazardLabel}
          />
        </StagePanel>
      </div>

      {/* right sidebar */}
      <div
        style={{
          position: 'absolute',
          left: MARGIN + LEFT_W + GAP,
          top: BODY_TOP,
          width: SIDE_W,
          height: BODY_H,
          display: 'flex',
          flexDirection: 'column',
          gap: GAP,
        }}
      >
        <div style={{ height: 236, flex: 'none' }}>
          <MapPanel
            scene={scene}
            simTime={simTime}
            frame={frame}
            width={SIDE_W}
            height={236}
            focus={null}
            contradictionEventIds={contradictionEventIds}
            macroView
            compact
          />
        </div>
        <div style={{ height: 286, flex: 'none' }}>
          <TelemetryPanel state={state} profile={replay.profile} height={286} />
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <DisputeCard state={state} scene={scene} />
        </div>
      </div>

      {/* cinema subtitle ticker */}
      <div
        style={{
          position: 'absolute',
          left: MARGIN,
          top: 1080 - MARGIN - TICKER_H,
          width: 1920 - MARGIN * 2,
          height: TICKER_H,
        }}
      >
        <CinemaTicker state={state} scene={scene} verifyResults={verifyResults} total={points.length} />
      </div>
    </AbsoluteFill>
  );
};

function formatElapsedLabel(seconds: number): string {
  return `T+${formatDuration(seconds)}`;
}

/* ------------------------------------------------------------------ */
/* Panel chrome                                                        */
/* ------------------------------------------------------------------ */

function StagePanel({
  index,
  title,
  right,
  accent,
  width,
  height,
  children,
}: {
  index: string;
  title: string;
  right?: string;
  accent: string;
  width: number;
  height: number;
  children: ReactNode;
}) {
  return (
    <Panel style={{ width, height, display: 'flex', flexDirection: 'column' }} accent={accent}>
      <div
        style={{
          height: PANEL_HEADER_H,
          flex: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          borderBottom: `1px solid ${COLORS.border}`,
          backgroundColor: 'rgba(7,16,21,0.72)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: 1.2,
              color: COLORS.bg,
              backgroundColor: accent,
              padding: '2px 6px',
            }}
          >
            {index}
          </span>
          <span style={{ fontFamily: FONT_MONO, fontSize: 11.5, letterSpacing: 1.8, color: COLORS.textDim, textTransform: 'uppercase' }}>
            {title}
          </span>
        </div>
        {right && (
          <span style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1, color: COLORS.textFaint }}>{right}</span>
        )}
      </div>
      <div style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' }}>{children}</div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Shared close-up projection                                          */
/* ------------------------------------------------------------------ */

interface CloseView {
  minX: number;
  minY: number;
  w: number;
  h: number;
  /** metres per pixel */
  u: number;
}

function closeView(
  state: ForensicState,
  closeBounds: number,
  width: number,
  height: number,
  preferredHalf?: number,
): CloseView {
  const half = Math.max(40, Math.min(closeBounds, preferredHalf ?? closeBounds));
  const h = half * 2;
  const w = h * (width / Math.max(1, height));
  return {
    minX: state.close_x_m - w / 2,
    minY: state.close_y_m - h / 2,
    w,
    h,
    u: h / Math.max(1, height),
  };
}

function CompassRose({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={0.9}>
      <circle r={r} fill="rgba(5,10,14,0.82)" stroke={COLORS.border} strokeWidth={r * 0.035} />
      {Array.from({ length: 12 }, (_, index) => {
        const angle = (index * 30 * Math.PI) / 180;
        const inner = index % 3 === 0 ? r * 0.66 : r * 0.78;
        return (
          <line
            key={index}
            x1={Math.sin(angle) * inner}
            y1={-Math.cos(angle) * inner}
            x2={Math.sin(angle) * r * 0.86}
            y2={-Math.cos(angle) * r * 0.86}
            stroke={COLORS.borderBright}
            strokeWidth={r * 0.035}
          />
        );
      })}
      <path d={`M0 ${-r * 0.6} L${r * 0.14} ${r * 0.14} L0 ${r * 0.02} L${-r * 0.14} ${r * 0.14} Z`} fill={COLORS.red} />
      <text y={-r * 0.68} textAnchor="middle" fontSize={r * 0.32} fill={COLORS.text} fontFamily={FONT_MONO}>
        N
      </text>
      <circle r={r * 0.05} fill={COLORS.cyan} />
    </g>
  );
}

function CloseScaleBar({ x, y, view, u }: { x: number; y: number; view: CloseView; u: number }) {
  const length = niceStep(view.w * 0.16);
  return (
    <g transform={`translate(${x} ${y})`}>
      <line x1={0} y1={0} x2={length} y2={0} stroke={COLORS.textDim} strokeWidth={u * 1.6} />
      <line x1={0} y1={-u * 4} x2={0} y2={u * 4} stroke={COLORS.textDim} strokeWidth={u * 1.6} />
      <line x1={length} y1={-u * 4} x2={length} y2={u * 4} stroke={COLORS.textDim} strokeWidth={u * 1.6} />
      <text x={length / 2} y={-u * 7} textAnchor="middle" fontSize={u * 12} fill={COLORS.textDim} fontFamily={FONT_MONO}>
        {formatMeters(length)}
      </text>
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Stage A · top-down                                                  */
/* ------------------------------------------------------------------ */

function TopDownStage({
  state,
  profile,
  width,
  height,
  frame,
  closeBounds,
  trail,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  frame: number;
  closeBounds: number;
  trail: Array<{ x: number; y: number }>;
  hazardLabel: string;
}) {
  if (profile.kind === 'aircraft') {
    return (
      <AircraftTopDown
        state={state}
        profile={profile}
        width={width}
        height={height}
        frame={frame}
        closeBounds={closeBounds}
        trail={trail}
        hazardLabel={hazardLabel}
      />
    );
  }
  if (profile.kind === 'bridge_channel') {
    return (
      <BridgeTopDown
        state={state}
        profile={profile}
        width={width}
        height={height}
        frame={frame}
        closeBounds={closeBounds}
        hazardLabel={hazardLabel}
      />
    );
  }
  return (
    <ShipTopDown
      state={state}
      profile={profile}
      width={width}
      height={height}
      frame={frame}
      closeBounds={closeBounds}
      hazardLabel={hazardLabel}
    />
  );
}

function SeaBackdrop({ view, u, rings = true }: { view: CloseView; u: number; rings?: boolean }) {
  const cx = view.minX + view.w * 0.5;
  const cy = view.minY + view.h * 0.5;
  return (
    <g>
      <rect
        x={view.minX}
        y={-(view.minY + view.h)}
        width={view.w}
        height={view.h}
        fill="#041016"
      />
      <rect
        x={view.minX}
        y={-(view.minY + view.h)}
        width={view.w}
        height={view.h}
        fill="url(#seaGradient)"
      />
      {rings &&
        [0.18, 0.32, 0.46, 0.6].map((fraction) => (
          <circle
            key={fraction}
            cx={cx}
            cy={-cy}
            r={Math.min(view.w, view.h) * fraction}
            fill="none"
            stroke={COLORS.cyan}
            strokeOpacity={0.07}
            strokeWidth={u * 1}
            strokeDasharray={`${u * 5} ${u * 9}`}
          />
        ))}
      {[0.25, 0.5, 0.75].map((fraction) => (
        <line
          key={fraction}
          x1={view.minX}
          y1={-(view.minY + view.h * fraction)}
          x2={view.minX + view.w}
          y2={-(view.minY + view.h * fraction)}
          stroke={COLORS.gridMinor}
          strokeWidth={u * 0.8}
          strokeDasharray={`${u * 2} ${u * 6}`}
        />
      ))}
    </g>
  );
}

function shipHullPath(L: number, B: number): string {
  const hx = (fraction: number) => (fraction - 0.5) * L;
  const hb = B / 2;
  return [
    `M ${hx(0)} 0`,
    `C ${hx(0.02)} ${-hb * 0.55} ${hx(0.09)} ${-hb} ${hx(0.18)} ${-hb}`,
    `L ${hx(0.91)} ${-hb}`,
    `C ${hx(0.975)} ${-hb} ${hx(1)} ${-hb * 0.62} ${hx(0.995)} ${-hb * 0.18}`,
    `Q ${hx(0.99)} 0 ${hx(0.995)} ${hb * 0.18}`,
    `C ${hx(1)} ${hb * 0.62} ${hx(0.975)} ${hb} ${hx(0.91)} ${hb}`,
    `L ${hx(0.18)} ${hb}`,
    `C ${hx(0.09)} ${hb} ${hx(0.02)} ${hb * 0.55} ${hx(0)} 0`,
    'Z',
  ].join(' ');
}

function Iceberg({
  x,
  y,
  size,
  u,
  frame,
  label,
}: {
  x: number;
  y: number;
  size: number;
  u: number;
  frame: number;
  label: string;
}) {
  const radii = [0.92, 1.24, 0.7, 1.36, 0.82, 1.12, 0.62, 1.28, 0.78, 1.05];
  const points = radii
    .map((radius, index) => {
      const angle = (index / radii.length) * Math.PI * 2;
      return `${Math.cos(angle) * radius * size},${Math.sin(angle) * radius * size * 0.72}`;
    })
    .join(' ');
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.18);
  return (
    <g transform={`translate(${x} ${-y})`}>
      <ellipse rx={size * 1.9} ry={size * 1.4} fill={COLORS.cyan} opacity={0.04 + pulse * 0.03} />
      <ellipse
        rx={size * 1.55}
        ry={size * 1.1}
        fill="none"
        stroke={COLORS.cyan}
        strokeOpacity={0.28}
        strokeWidth={u * 1.2}
        strokeDasharray={`${u * 4} ${u * 6}`}
      />
      <polygon points={points} fill="#bfdae8" fillOpacity={0.92} stroke="#e8f7ff" strokeWidth={u * 1.2} />
      <polygon points={points} fill="url(#iceGradient)" opacity={0.85} />
      <path d={`M ${-size * 0.7} 0 L ${size * 0.1} ${-size * 0.5} L ${size * 0.55} ${size * 0.15}`} fill="none" stroke="#ffffff" strokeOpacity={0.4} strokeWidth={u * 0.8} />
      <text y={u * 4} textAnchor="middle" fontSize={u * 10.5} fontWeight={700} fill="#082430" fontFamily={FONT_MONO} letterSpacing="0.06em">
        {label}
      </text>
    </g>
  );
}

function ShipTopDown({
  state,
  profile,
  width,
  height,
  frame,
  closeBounds,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  frame: number;
  closeBounds: number;
  hazardLabel: string;
}) {
  const L = profile.length_m;
  const B = profile.beam_or_span_m;
  const view = closeView(state, closeBounds, width, height, Math.max(L * 0.62, 90));
  const u = view.u;
  const hull = shipHullPath(L, B);
  const hx = (fraction: number) => (fraction - 0.5) * L;
  const funnels = Math.max(0, profile.funnel_or_engine_count);
  const funnelFracs = funnels <= 1 ? [0.5] : Array.from({ length: funnels }, (_, i) => 0.33 + (i * 0.36) / (funnels - 1));
  const breachStart = state.breach_start_frac;
  const breachEnd = state.breach_end_frac;
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.28);
  const launched = state.lifeboats_launched;

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`${view.minX} ${-(view.minY + view.h)} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ display: 'block' }}
    >
      <defs>
        <linearGradient id="seaGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06141b" />
          <stop offset="100%" stopColor="#02080b" />
        </linearGradient>
        <linearGradient id="iceGradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#6fb6d3" stopOpacity={0.25} />
        </linearGradient>
        <linearGradient id="hullGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#25343d" />
          <stop offset="55%" stopColor="#17242b" />
          <stop offset="100%" stopColor="#0d171c" />
        </linearGradient>
        <filter id="breachGlow" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation={u * 3} result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={u * 1.6} />
        </filter>
      </defs>

      <SeaBackdrop view={view} u={u} />

      {/* ship */}
      <g transform={`translate(${state.close_x_m} ${-state.close_y_m}) rotate(${state.heading_deg + 90})`}>
        {/* wake */}
        <g opacity={0.34}>
          {[-1, 1].map((side) => (
            <path
              key={side}
              d={`M ${hx(1)} ${side * B * 0.24} C ${hx(1) + L * 0.08} ${side * B * 0.28} ${hx(1) + L * 0.16} ${side * B * 0.55} ${hx(1) + L * 0.26} ${side * B * 0.95}`}
              fill="none"
              stroke={COLORS.white}
              strokeOpacity={0.35}
              strokeWidth={u * 1.4}
              strokeLinecap="round"
            />
          ))}
          <path
            d={`M ${hx(0)} 0 Q ${hx(0) + L * 0.04} ${-B * 0.35} ${hx(0) + L * 0.14} ${-B * 0.8} M ${hx(0)} 0 Q ${hx(0) + L * 0.04} ${B * 0.35} ${hx(0) + L * 0.14} ${B * 0.8}`}
            fill="none"
            stroke={COLORS.white}
            strokeOpacity={0.22}
            strokeWidth={u * 1.2}
            strokeLinecap="round"
          />
        </g>

        <path d={hull} fill="url(#hullGradient)" stroke="#4f6b78" strokeWidth={u * 1.3} />
        <path d={hull} fill="none" stroke={COLORS.cyan} strokeOpacity={0.18} strokeWidth={u * 0.7} />

        {/* deck */}
        <rect x={hx(0.08)} y={-B * 0.39} width={L * 0.86} height={B * 0.78} rx={B * 0.22} fill="#1b2931" stroke="#3c5460" strokeWidth={u * 0.8} />
        {/* superstructure blocks */}
        {[
          { x: 0.2, w: 0.1, y: 0.24, h: 0.5, fill: '#aebcc4' },
          { x: 0.32, w: 0.13, y: 0.2, h: 0.42, fill: '#93a4ad' },
          { x: 0.47, w: 0.14, y: 0.18, h: 0.38, fill: '#85979f' },
          { x: 0.63, w: 0.11, y: 0.16, h: 0.34, fill: '#76878f' },
          { x: 0.76, w: 0.1, y: 0.14, h: 0.3, fill: '#687980' },
        ].map((block, index) => (
          <g key={index}>
            <rect
              x={hx(block.x)}
              y={-B * block.y}
              width={L * block.w}
              height={B * block.h}
              rx={B * 0.05}
              fill={block.fill}
              fillOpacity={0.9}
              stroke="#d7e3e8"
              strokeOpacity={0.28}
              strokeWidth={u * 0.7}
            />
            <rect
              x={hx(block.x) + L * 0.008}
              y={-B * block.y + B * 0.04}
              width={L * block.w - L * 0.016}
              height={B * block.h - B * 0.08}
              fill="none"
              stroke="#26343b"
              strokeOpacity={0.5}
              strokeWidth={u * 0.6}
            />
          </g>
        ))}
        {/* bridge wings */}
        <rect x={hx(0.24)} y={-B * 0.48} width={L * 0.045} height={B * 0.96} rx={B * 0.06} fill="#c8d5db" stroke="#eef7fa" strokeOpacity={0.4} strokeWidth={u * 0.8} />

        {/* funnels */}
        {funnelFracs.map((fraction, index) => (
          <g key={index}>
            <ellipse cx={hx(fraction)} cy={0} rx={B * 0.11} ry={B * 0.085} fill="#c58a4a" stroke="#f0c28a" strokeOpacity={0.55} strokeWidth={u * 0.8} />
            <ellipse cx={hx(fraction)} cy={0} rx={B * 0.07} ry={B * 0.05} fill="#1a1d20" />
            <ellipse cx={hx(fraction)} cy={-B * 0.012} rx={B * 0.05} ry={B * 0.032} fill="#07090a" />
          </g>
        ))}

        {/* watertight compartment lines */}
        <g stroke={COLORS.cyan} strokeOpacity={0.32} strokeWidth={u * 0.8} strokeDasharray={`${u * 2.5} ${u * 3}`}>
          {profile.compartments.map((compartment) => (
            <line key={compartment.id} x1={hx(compartment.x_start_frac)} y1={-B * 0.44} x2={hx(compartment.x_start_frac)} y2={B * 0.44} />
          ))}
          {profile.compartments.length > 0 && (
            <line
              x1={hx(profile.compartments[profile.compartments.length - 1].x_end_frac)}
              y1={-B * 0.44}
              x2={hx(profile.compartments[profile.compartments.length - 1].x_end_frac)}
              y2={B * 0.44}
            />
          )}
        </g>

        {/* breach stripe */}
        {breachStart != null && breachEnd != null && (
          <g filter="url(#breachGlow)">
            <line
              x1={hx(breachStart)}
              y1={-B * 0.48}
              x2={hx(breachEnd)}
              y2={-B * 0.48}
              stroke={COLORS.red}
              strokeWidth={B * 0.07}
              strokeLinecap="round"
              opacity={0.55 + pulse * 0.35}
            />
            <line
              x1={hx(breachStart)}
              y1={-B * 0.48}
              x2={hx(breachEnd)}
              y2={-B * 0.48}
              stroke="#ffd0d5"
              strokeWidth={B * 0.018}
              strokeDasharray={`${B * 0.05} ${B * 0.04}`}
              opacity={0.9}
            />
          </g>
        )}

        {/* lifeboats rowing away */}
        {Array.from({ length: 16 }, (_, index) => {
          const progress = clamp(launched - index, 0, 1);
          if (progress <= 0.01) return null;
          const side = index % 2 === 0 ? -1 : 1;
          const slot = Math.floor(index / 2);
          const bx = hx(0.16 + slot * 0.085) - progress * L * 0.06;
          const by = side * (B * 0.62 + progress * B * 2.4);
          const boatL = L * 0.022;
          const boatB = B * 0.055;
          return (
            <g key={index} transform={`translate(${bx} ${by}) rotate(${side * progress * 32})`} opacity={Math.min(1, progress * 2.2)}>
              <path
                d={`M ${-boatL / 2} 0 Q 0 ${-boatB} ${boatL / 2} 0 Q 0 ${boatB} ${-boatL / 2} 0 Z`}
                fill="#d9b26a"
                stroke="#6f5326"
                strokeWidth={u * 0.7}
              />
              <line x1={-boatL * 0.3} y1={0} x2={boatL * 0.3} y2={0} stroke="#8a6a35" strokeWidth={u * 0.6} />
              <circle cy={0} r={boatB * 0.35} fill="#ffd27a" opacity={0.9} />
            </g>
          );
        })}
      </g>

      {/* hazard in the absolute close-up frame */}
      {state.hazard_x_m != null && state.hazard_y_m != null && (
        <Iceberg x={state.hazard_x_m} y={state.hazard_y_m} size={Math.max(B * 0.76, 21)} u={u} frame={frame} label={hazardLabel} />
      )}

      <CompassRose x={view.minX + view.w - u * 52} y={-(view.minY + view.h) + u * 52} r={u * 30} />
      <CloseScaleBar x={view.minX + u * 18} y={-(view.minY) - u * 22} view={view} u={u} />
      <text
        x={view.minX + u * 18}
        y={-(view.minY + view.h) + u * 22}
        fontSize={u * 12}
        fill={COLORS.textDim}
        fontFamily={FONT_MONO}
        letterSpacing="0.14em"
      >
        HDG {state.heading_deg.toFixed(0)}° · CLOSE FRAME {state.close_x_m.toFixed(0)}/{state.close_y_m.toFixed(0)} m
      </text>
    </svg>
  );
}

function AircraftTopDown({
  state,
  profile,
  width,
  height,
  frame,
  closeBounds,
  trail,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  frame: number;
  closeBounds: number;
  trail: Array<{ x: number; y: number }>;
  hazardLabel: string;
}) {
  const L = profile.length_m;
  const B = profile.beam_or_span_m;
  const view = closeView(state, closeBounds, width, height, Math.max(L * 3.2, 80));
  const u = view.u;
  // Fit the whole aircraft inside the panel at any heading: the old formula
  // ignored view.h and cropped the nose/tail on wide Stage A panels.
  const headingRad = (state.heading_deg * Math.PI) / 180;
  const extentX = Math.abs(L * Math.cos(headingRad)) + Math.abs(B * Math.sin(headingRad));
  const extentY = Math.abs(L * Math.sin(headingRad)) + Math.abs(B * Math.cos(headingRad));
  const glyphScale = Math.max(
    1,
    Math.min((view.w * 0.34) / Math.max(1, extentX), (view.h * 0.66) / Math.max(1, extentY)),
  );
  const trailPath = trail.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${-point.y}`).join(' ');

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`${view.minX} ${-(view.minY + view.h)} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ display: 'block' }}
    >
      <defs>
        <linearGradient id="seaGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06141b" />
          <stop offset="100%" stopColor="#02080b" />
        </linearGradient>
        <linearGradient id="planeGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#eaf6fb" />
          <stop offset="100%" stopColor="#8da9b8" />
        </linearGradient>
      </defs>
      <SeaBackdrop view={view} u={u} rings={false} />

      {trail.length > 1 && (
        <path
          d={trailPath}
          fill="none"
          stroke={COLORS.cyan}
          strokeWidth={u * 1.6}
          strokeDasharray={`${u * 6} ${u * 5}`}
          opacity={0.5}
        />
      )}

      <g transform={`translate(${state.close_x_m} ${-state.close_y_m}) rotate(${state.heading_deg + 90}) scale(${glyphScale})`}>
        {/* A320 silhouette, nose to the left */}
        <path
          d={[
            `M ${-L / 2} 0`,
            `C ${-L * 0.44} ${-B * 0.035} ${-L * 0.36} ${-B * 0.055} ${-L * 0.28} ${-B * 0.06}`,
            `L ${-L * 0.06} ${-B * 0.07}`,
            `L ${L * 0.06} ${-B * 0.5}`,
            `L ${L * 0.13} ${-B * 0.5}`,
            `L ${L * 0.1} ${-B * 0.075}`,
            `L ${L * 0.32} ${-B * 0.065}`,
            `L ${L * 0.36} ${-B * 0.24}`,
            `L ${L * 0.42} ${-B * 0.24}`,
            `L ${L * 0.4} ${-B * 0.055}`,
            `L ${L / 2} ${-B * 0.02}`,
            `L ${L / 2} ${B * 0.02}`,
            `L ${L * 0.4} ${B * 0.055}`,
            `L ${L * 0.42} ${B * 0.24}`,
            `L ${L * 0.36} ${B * 0.24}`,
            `L ${L * 0.32} ${B * 0.065}`,
            `L ${L * 0.1} ${B * 0.075}`,
            `L ${L * 0.13} ${B * 0.5}`,
            `L ${L * 0.06} ${B * 0.5}`,
            `L ${-L * 0.06} ${B * 0.07}`,
            `L ${-L * 0.28} ${B * 0.06}`,
            `C ${-L * 0.36} ${B * 0.055} ${-L * 0.44} ${B * 0.035} ${-L / 2} 0`,
            'Z',
          ].join(' ')}
          fill="url(#planeGradient)"
          stroke="#f4fbff"
          strokeOpacity={0.65}
          strokeWidth={u * (1 / glyphScale)}
        />
        {/* engines */}
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${-L * 0.02} ${side * B * 0.24})`}>
            <ellipse rx={L * 0.055} ry={B * 0.035} fill="#5d707b" stroke="#c9dbe4" strokeWidth={u * (0.7 / glyphScale)} />
            <ellipse cx={-L * 0.045} rx={L * 0.012} ry={B * 0.026} fill="#162027" />
          </g>
        ))}
        {/* cockpit + cabin windows */}
        <path d={`M ${-L * 0.46} 0 L ${-L * 0.4} ${-B * 0.028} L ${-L * 0.4} ${B * 0.028} Z`} fill="#2a4a5a" opacity={0.9} />
        {Array.from({ length: 12 }, (_, index) => (
          <circle
            key={index}
            cx={-L * 0.34 + index * L * 0.05}
            cy={0}
            r={B * 0.006}
            fill="#2a4a5a"
            opacity={0.8}
          />
        ))}
      </g>

      {/* bird flock hazard */}
      {state.hazard_x_m != null && state.hazard_y_m != null && (
        <g transform={`translate(${state.hazard_x_m} ${-state.hazard_y_m})`}>
          {Array.from({ length: 9 }, (_, index) => {
            const angle = index * 2.1;
            const spread = Math.max(view.w * 0.05, B * 0.8);
            const bx = Math.cos(angle) * spread * (0.35 + (index % 3) * 0.28) + Math.sin(frame * 0.09 + index) * u * 5;
            const by = Math.sin(angle) * spread * 0.5 + Math.cos(frame * 0.11 + index) * u * 4;
            const s = Math.max(u * 7, 2);
            return (
              <path
                key={index}
                d={`M ${bx - s * 1.6} ${by} Q ${bx - s * 0.7} ${by - s} ${bx} ${by} Q ${bx + s * 0.7} ${by - s} ${bx + s * 1.6} ${by}`}
                fill="none"
                stroke="#dce9ef"
                strokeWidth={u * 1.1}
                strokeLinecap="round"
                opacity={0.85}
              />
            );
          })}
          <text y={-Math.max(view.w * 0.055, B * 0.9)} textAnchor="middle" fontSize={u * 12} fill={COLORS.amber} fontFamily={FONT_MONO}>
            {hazardLabel}
          </text>
        </g>
      )}

      <CompassRose x={view.minX + view.w - u * 52} y={-(view.minY + view.h) + u * 52} r={u * 30} />
      <CloseScaleBar x={view.minX + u * 18} y={-(view.minY) - u * 22} view={view} u={u} />
      <text x={view.minX + u * 18} y={-(view.minY + view.h) + u * 22} fontSize={u * 12} fill={COLORS.textDim} fontFamily={FONT_MONO}>
        HDG {state.heading_deg.toFixed(0)}° · GLYPH ×{glyphScale.toFixed(1)}
      </text>
    </svg>
  );
}

function BridgeTopDown({
  state,
  profile,
  width,
  height,
  frame,
  closeBounds,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  frame: number;
  closeBounds: number;
  hazardLabel: string;
}) {
  const L = profile.length_m;
  const B = profile.beam_or_span_m;
  const view = closeView(state, closeBounds, width, height, Math.max(L * 0.72, 90));
  const u = view.u;
  const hx = (fraction: number) => (fraction - 0.5) * L;
  const lightsOn = state.lights_on;
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.25);
  const anchorDropped = /anchor|allision|contact|collision/i.test(state.label) || state.bridge_span_collapsed;
  const hazardX = state.hazard_x_m ?? hx(0.95);
  const hazardY = state.hazard_y_m ?? 0;

  // close_x/close_y is the vessel's centre/anchor reference, while the pier is
  // the fixed structure at hazard_x/hazard_y. At impact the centre reference
  // coincides with the pier, which would put the pier amidships. Offset the
  // pier to the starboard-bow contact point instead (hx(0)..hx(0.15) band).
  const contactX = hx(0.06);
  const contactY = -B * 0.56;
  const headingRad = (state.heading_deg * Math.PI) / 180;
  const sinHeading = Math.sin(headingRad);
  const cosHeading = Math.cos(headingRad);
  const pierX = hazardX - contactX * sinHeading - contactY * cosHeading;
  const pierY = hazardY - contactX * cosHeading + contactY * sinHeading;

  const hull = [
    `M ${hx(0)} 0`,
    `C ${hx(0.03)} ${-B * 0.3} ${hx(0.07)} ${-B * 0.5} ${hx(0.14)} ${-B * 0.5}`,
    `L ${hx(0.95)} ${-B * 0.5}`,
    `Q ${hx(1)} ${-B * 0.5} ${hx(1)} ${-B * 0.2}`,
    `L ${hx(1)} ${B * 0.2}`,
    `Q ${hx(1)} ${B * 0.5} ${hx(0.95)} ${B * 0.5}`,
    `L ${hx(0.14)} ${B * 0.5}`,
    `C ${hx(0.07)} ${B * 0.5} ${hx(0.03)} ${B * 0.3} ${hx(0)} 0`,
    'Z',
  ].join(' ');

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`${view.minX} ${-(view.minY + view.h)} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ display: 'block' }}
    >
      <defs>
        <linearGradient id="seaGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06141b" />
          <stop offset="100%" stopColor="#02080b" />
        </linearGradient>
        <linearGradient id="hullGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#26353d" />
          <stop offset="100%" stopColor="#0d171c" />
        </linearGradient>
        <linearGradient id="spanGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c9a45f" />
          <stop offset="100%" stopColor="#6b5026" />
        </linearGradient>
      </defs>
      <SeaBackdrop view={view} u={u} />

      {/* bridge span perpendicular to the channel */}
      {(() => {
        const spanHalf = Math.max(view.w, view.h) * 0.75;
        return (
          <g opacity={0.95} transform={`rotate(${state.heading_deg} ${pierX} ${-(pierY)})`}>
            <rect x={pierX - spanHalf} y={-(pierY) - B * 0.1} width={spanHalf * 2} height={B * 0.2} fill="url(#spanGradient)" opacity={0.22} />
            <line x1={pierX - spanHalf} y1={-(pierY) - B * 0.1} x2={pierX + spanHalf} y2={-(pierY) - B * 0.1} stroke="#c9a45f" strokeWidth={u * 1.4} />
            <line x1={pierX - spanHalf} y1={-(pierY) + B * 0.1} x2={pierX + spanHalf} y2={-(pierY) + B * 0.1} stroke="#c9a45f" strokeWidth={u * 1.4} />
            {Array.from({ length: 36 }, (_, index) => {
              const x = pierX - spanHalf + (index * spanHalf * 2) / 35;
              const broken = state.bridge_span_collapsed && Math.abs(x - pierX) < view.w * 0.09;
              if (broken) return null;
              return (
                <line
                  key={index}
                  x1={x}
                  y1={-(pierY) - B * 0.1}
                  x2={x + view.w * 0.012}
                  y2={-(pierY) + B * 0.1}
                  stroke="#a8844a"
                  strokeWidth={u * 0.7}
                  opacity={0.7}
                />
              );
            })}
            {/* collapsed pieces */}
            {state.bridge_span_collapsed && (
              <g>
                {[-1, 1].map((side) => (
                  <g key={side} transform={`rotate(${side * 24} ${pierX + side * view.w * 0.09} ${-(pierY)})`}>
                    <rect
                      x={pierX + side * view.w * 0.09 - (side > 0 ? 0 : view.w * 0.09)}
                      y={-(pierY) - B * 0.08}
                      width={view.w * 0.09}
                      height={B * 0.16}
                      fill="#7d5f30"
                      opacity={0.8}
                    />
                  </g>
                ))}
                <circle cx={pierX} cy={-(pierY)} r={B * (0.5 + pulse * 0.2)} fill={COLORS.orange} opacity={0.16} />
              </g>
            )}
          </g>
        );
      })()}

      {/* bridge pier */}
      <g transform={`translate(${pierX} ${-(pierY)})`}>
        <rect x={-B * 0.12} y={-B * 0.5} width={B * 0.24} height={B} fill="#4a3f31" stroke="#8a7354" strokeWidth={u * 1} />
        <rect x={-B * 0.22} y={-B * 0.55} width={B * 0.44} height={B * 0.12} fill="#6d5b42" stroke="#a89070" strokeWidth={u * 0.8} />
        <text y={B * 0.72} textAnchor="middle" fontSize={u * 12} fill="#c9a45f" fontFamily={FONT_MONO}>
          {hazardLabel}
        </text>
      </g>

      {/* container ship */}
      <g transform={`translate(${state.close_x_m} ${-state.close_y_m}) rotate(${state.heading_deg + 90})`}>
        <path d={hull} fill="url(#hullGradient)" stroke="#58717d" strokeWidth={u * 1.2} />
        <rect x={hx(0.12)} y={-B * 0.4} width={L * 0.8} height={B * 0.8} rx={B * 0.08} fill="#1c2931" stroke="#3c5460" strokeWidth={u * 0.7} />
        {/* container stacks */}
        {Array.from({ length: 22 }, (_, index) => {
          const x = hx(0.18 + (index % 11) * 0.062);
          const row = index < 11 ? -1 : 1;
          const colors = ['#b05c3b', '#3f7f86', '#8f7a3d', '#5d6f8a', '#a34d4d'];
          return (
            <rect
              key={index}
              x={x}
              y={row * B * 0.3 - B * 0.09}
              width={L * 0.05}
              height={B * 0.18}
              fill={colors[index % colors.length]}
              fillOpacity={0.78}
              stroke="#10181c"
              strokeWidth={u * 0.5}
            />
          );
        })}
        {/* deck lights */}
        {Array.from({ length: 26 }, (_, index) => {
          const x = hx(0.08 + index * 0.034);
          const side = index % 2 === 0 ? -1 : 1;
          return (
            <circle
              key={index}
              cx={x}
              cy={side * B * 0.45}
              r={u * 2.2}
              fill={lightsOn ? '#ffd27a' : '#142029'}
              opacity={lightsOn ? 0.95 : 0.8}
            />
          );
        })}
        {/* bridge tower */}
        <rect x={hx(0.78)} y={-B * 0.3} width={L * 0.08} height={B * 0.6} rx={B * 0.04} fill="#aebcc4" stroke="#d7e3e8" strokeOpacity={0.4} strokeWidth={u * 0.7} />
        {/* anchor + chain */}
        <g transform={`translate(${hx(0.09)} ${B * 0.18})`} stroke={anchorDropped ? COLORS.amber : '#5e7480'} strokeWidth={u * 1.3} fill="none">
          <circle r={B * 0.05} />
          <line x1={0} y1={B * 0.05} x2={0} y2={B * 0.22} />
          <path d={`M ${-B * 0.08} ${B * 0.16} Q 0 ${B * 0.28} ${B * 0.08} ${B * 0.16}`} />
          {anchorDropped && (
            <line x1={0} y1={B * 0.22} x2={-B * 0.1} y2={B * (0.3 + 0.5 * (0.5 + 0.5 * Math.sin(frame * 0.08)))} strokeDasharray={`${u * 3} ${u * 3}`} />
          )}
        </g>
      </g>

      <CompassRose x={view.minX + view.w - u * 52} y={-(view.minY + view.h) + u * 52} r={u * 30} />
      <CloseScaleBar x={view.minX + u * 18} y={-(view.minY) - u * 22} view={view} u={u} />
      <text x={view.minX + u * 18} y={-(view.minY + view.h) + u * 22} fontSize={u * 12} fill={COLORS.textDim} fontFamily={FONT_MONO}>
        {lightsOn ? 'DECK LIGHTS ON' : 'DECK LIGHTS OUT'} · {state.bridge_span_collapsed ? 'SPAN COLLAPSED' : 'SPAN STANDING'}
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Stage B · longitudinal side elevation                               */
/* ------------------------------------------------------------------ */

function SideProfile({
  state,
  profile,
  replay,
  width,
  height,
  frame,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  replay: ForensicReplay;
  width: number;
  height: number;
  frame: number;
  hazardLabel: string;
}) {
  if (profile.kind === 'aircraft') {
    return <AircraftSideProfile state={state} profile={profile} replay={replay} width={width} height={height} frame={frame} />;
  }
  if (profile.kind === 'bridge_channel') {
    return (
      <BridgeSideProfile
        state={state}
        profile={profile}
        width={width}
        height={height}
        frame={frame}
        hazardLabel={hazardLabel}
      />
    );
  }
  return <ShipSideProfile state={state} profile={profile} width={width} height={height} frame={frame} />;
}

function WaterSurface({
  minX,
  width,
  top,
  bottom,
  u,
  frame,
}: {
  minX: number;
  width: number;
  top: number;
  bottom: number;
  u: number;
  frame: number;
}) {
  const waveY = -2 * u;
  const segments = 60;
  let path = `M ${minX} ${waveY}`;
  for (let index = 1; index <= segments; index += 1) {
    const x = minX + (index / segments) * width;
    const y = waveY + Math.sin(index * 0.7 + frame * 0.06) * u * 1.4;
    path += ` L ${x} ${y}`;
  }
  path += ` L ${minX + width} ${bottom} L ${minX} ${bottom} Z`;
  return (
    <g>
      <rect x={minX} y={0} width={width} height={Math.max(0, bottom)} fill="#04151e" opacity={0.72} />
      <path d={path} fill="url(#waterGradient)" opacity={0.9} />
      <line x1={minX} y1={0} x2={minX + width} y2={0} stroke={COLORS.cyan} strokeOpacity={0.45} strokeWidth={u * 1.2} />
      <text x={minX + width - u * 10} y={-u * 8} textAnchor="end" fontSize={u * 11} fill={COLORS.cyan} fontFamily={FONT_MONO} opacity={0.7}>
        WATERLINE
      </text>
    </g>
  );
}

function ShipSideProfile({
  state,
  profile,
  width,
  height,
  frame,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  frame: number;
}) {
  const L = profile.length_m;
  const H = Math.max(8, profile.height_m);
  const aspect = width / Math.max(1, height);
  const viewW = L * 1.16;
  const viewH = viewW / aspect;
  const minX = -L * 0.08;
  const top = -viewH * 0.72;
  const u = viewH / Math.max(1, height);
  const deckH = H * 0.5;
  const draft = Math.max(3, H * 0.26);
  const funnels = Math.max(0, profile.funnel_or_engine_count);
  const funnelStanding =
    state.funnels_standing ??
    (state.hull_state === 'broken' || state.hull_state === 'collapsed' ? 0 : funnels);
  const lightsOn = state.lights_on;
  const splitting = state.hull_state === 'splitting' || state.hull_state === 'broken';
  const breakX = (state.break_frac ?? 0.55) * L;
  const sternAngle = state.stern_angle_deg ?? 0;
  const pitch = state.pitch_deg;
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.3);

  // The true pitch can reach -80°, so shrink (never clamp) the rotated hull to
  // keep it legible in the wide side-elevation strip.
  const tiltRad = (Math.min(100, Math.abs(pitch) + (splitting ? Math.abs(sternAngle) : 0)) * Math.PI) / 180;
  const boundingH = L * Math.abs(Math.sin(tiltRad)) + H * 1.2 * Math.abs(Math.cos(tiltRad));
  const boundingW = L * Math.abs(Math.cos(tiltRad)) + H * 1.2 * Math.abs(Math.sin(tiltRad));
  const fitScale = Math.min(1, (viewH * 0.9) / Math.max(1, boundingH), (viewW * 0.95) / Math.max(1, boundingW));

  const hull = [
    `M 0 ${-deckH * 0.72}`,
    `C ${L * 0.01} ${-deckH * 0.32} ${L * 0.03} ${draft} ${L * 0.1} ${draft}`,
    `L ${L * 0.9} ${draft}`,
    `C ${L * 0.97} ${draft} ${L} ${draft * 0.55} ${L} ${-deckH * 0.18}`,
    `L ${L * 0.985} ${-deckH}`,
    `L ${L * 0.05} ${-deckH}`,
    `C ${L * 0.015} ${-deckH} ${L * 0.005} ${-deckH * 0.45} 0 ${-deckH * 0.72}`,
    'Z',
  ].join(' ');

  const deckHouse = { x: L * 0.2, w: L * 0.54, y: -deckH - H * 0.3, h: H * 0.3 };
  const bridge = { x: L * 0.235, w: L * 0.1, y: -deckH - H * 0.46, h: H * 0.46 };

  const renderHull = (clipId?: string) => (
    <g clipPath={clipId ? `url(#${clipId})` : undefined}>
      <path d={hull} fill="url(#shipHull)" stroke="#5c727e" strokeWidth={u * 1.2} />
      <path d={hull} fill="none" stroke={COLORS.cyan} strokeOpacity={0.16} strokeWidth={u * 0.6} />
      {/* deck */}
      <line x1={L * 0.05} y1={-deckH} x2={L * 0.985} y2={-deckH} stroke="#8fa3ad" strokeWidth={u * 1.2} />
      {/* superstructure */}
      <rect x={deckHouse.x} y={deckHouse.y} width={deckHouse.w} height={deckHouse.h} fill="#9fb0b9" fillOpacity={0.92} stroke="#d7e3e8" strokeOpacity={0.3} strokeWidth={u * 0.6} />
      <rect x={bridge.x} y={bridge.y} width={bridge.w} height={bridge.h} fill="#c3d1d8" fillOpacity={0.95} stroke="#eef7fa" strokeOpacity={0.4} strokeWidth={u * 0.7} />
      {Array.from({ length: 6 }, (_, index) => (
        <rect
          key={index}
          x={deckHouse.x + (index * deckHouse.w) / 6 + u * 2}
          y={deckHouse.y + deckHouse.h * 0.24}
          width={deckHouse.w / 10}
          height={deckHouse.h * 0.16}
          fill={lightsOn ? '#ffd27a' : '#16222b'}
          opacity={lightsOn ? 0.9 : 0.85}
        />
      ))}

      {/* funnels */}
      {Array.from({ length: funnels }, (_, index) => {
        const baseX = L * (0.34 + index * (0.36 / Math.max(1, funnels - 1)));
        const baseY = -deckH - H * 0.3;
        const fw = L * 0.024;
        const fh = H * 0.55;
        const remaining = funnelStanding;
        const upright = index < Math.floor(remaining);
        const partial = index === Math.floor(remaining) ? remaining - Math.floor(remaining) : 0;
        const tilt = upright ? 0 : partial > 0 ? (1 - partial) * 82 : 82;
        const opacity = tilt > 70 ? 0.42 : 1;
        return (
          <g key={index} transform={`rotate(${tilt} ${baseX} ${baseY})`} opacity={opacity}>
            <path
              d={`M ${baseX - fw / 2} ${baseY} L ${baseX - fw * 0.38} ${baseY - fh} L ${baseX + fw * 0.38} ${baseY - fh} L ${baseX + fw / 2} ${baseY} Z`}
              fill="#c58a4a"
              stroke="#f0c28a"
              strokeOpacity={0.6}
              strokeWidth={u * 0.8}
            />
            <rect x={baseX - fw * 0.42} y={baseY - fh - H * 0.05} width={fw * 0.84} height={H * 0.05} fill="#1b1d20" />
            <line x1={baseX - fw * 0.5} y1={baseY - fh * 0.25} x2={baseX + fw * 0.5} y2={baseY - fh * 0.25} stroke="#7c5124" strokeWidth={u * 0.7} />
          </g>
        );
      })}

      {/* portholes + deck lights */}
      {Array.from({ length: 28 }, (_, index) => (
        <circle
          key={`p-${index}`}
          cx={L * 0.08 + index * L * 0.03}
          cy={-deckH * 0.35}
          r={u * 1.4}
          fill={lightsOn ? '#ffd27a' : '#142029'}
          opacity={lightsOn ? 0.92 : 0.75}
        />
      ))}
      {lightsOn && <rect x={L * 0.05} y={-deckH} width={L * 0.935} height={u * 2} fill="#ffd27a" opacity={0.16} />}
      {/* watertight bulkheads */}
      <g stroke={COLORS.cyan} strokeOpacity={0.38} strokeWidth={u * 0.8} strokeDasharray={`${u * 3} ${u * 3}`}>
        {profile.compartments.map((compartment) => (
          <line key={compartment.id} x1={compartment.x_start_frac * L} y1={-deckH} x2={compartment.x_start_frac * L} y2={draft} />
        ))}
        {profile.compartments.length > 0 && (
          <line
            x1={profile.compartments[profile.compartments.length - 1].x_end_frac * L}
            y1={-deckH}
            x2={profile.compartments[profile.compartments.length - 1].x_end_frac * L}
            y2={draft}
          />
        )}
      </g>
      {/* breach */}
      {state.breach_start_frac != null && state.breach_end_frac != null && (
        <line
          x1={state.breach_start_frac * L}
          y1={draft * 0.9}
          x2={state.breach_end_frac * L}
          y2={draft * 0.9}
          stroke={COLORS.red}
          strokeWidth={u * 4}
          strokeLinecap="round"
          opacity={0.5 + pulse * 0.4}
        />
      )}
    </g>
  );

  const renderFlooding = (clipId?: string) => (
    <g clipPath={clipId ? `url(#${clipId})` : undefined}>
      <g clipPath="url(#shipHullClip)">
        {profile.compartments.map((compartment) => {
          const fill = state.compartment_fill[compartment.id] ?? 0;
          if (fill <= 0.01) return null;
          const x = compartment.x_start_frac * L;
          const w = (compartment.x_end_frac - compartment.x_start_frac) * L;
          const waterTop = draft - fill * (draft + deckH);
          const waterH = draft - waterTop;
          return (
            <g key={compartment.id}>
              <rect x={x} y={waterTop} width={w} height={waterH} fill="url(#floodWater)" opacity={0.82} />
              <path
                d={`M ${x} ${waterTop} Q ${x + w * 0.25} ${waterTop - u * 2} ${x + w * 0.5} ${waterTop} T ${x + w} ${waterTop}`}
                fill="none"
                stroke="#8fe4ff"
                strokeWidth={u * 0.9}
                opacity={0.65}
              />
            </g>
          );
        })}
      </g>
    </g>
  );

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`${minX} ${top} ${viewW} ${viewH}`}
      preserveAspectRatio="xMidYMid meet"
      style={{ display: 'block' }}
    >
      <defs>
        <linearGradient id="waterGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#17607a" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#04151e" stopOpacity={0.2} />
        </linearGradient>
        <linearGradient id="shipHull" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b3b44" />
          <stop offset="100%" stopColor="#0e181d" />
        </linearGradient>
        <linearGradient id="floodWater" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#57c8ee" stopOpacity={0.8} />
          <stop offset="100%" stopColor="#0b5f82" stopOpacity={0.9} />
        </linearGradient>
        <clipPath id="shipHullClip">
          <path d={hull} />
        </clipPath>
        <clipPath id="bowSection">
          <rect x={-L} y={-viewH} width={breakX + L} height={viewH * 3} />
        </clipPath>
        <clipPath id="sternSection">
          <rect x={breakX} y={-viewH} width={L * 2} height={viewH * 3} />
        </clipPath>
      </defs>

      <rect x={minX} y={top} width={viewW} height={viewH} fill="#030a0d" />
      <WaterSurface minX={minX} width={viewW} top={top} bottom={viewH + top} u={u} frame={frame} />

      {/* SVG y grows downward, so rotate(+pitch) is the specified -pitch_deg in a
          y-up frame: negative pitch dips the bow while the stern rises. */}
      <g transform={`translate(${L * 0.5} 0) scale(${fitScale}) translate(${-L * 0.5} 0) rotate(${pitch} ${L * 0.5} 0)`}>
        {splitting ? (
          <>
            <g>{renderHull('bowSection')}{renderFlooding('bowSection')}</g>
            <g transform={`rotate(${sternAngle} ${breakX} 0)`}>{renderHull('sternSection')}{renderFlooding('sternSection')}</g>
            {/* fracture */}
            <g>
              <path
                d={`M ${breakX} ${-deckH} ${Array.from({ length: 9 }, (_, index) => {
                  const y = -deckH + ((index + 1) * (draft + deckH)) / 9;
                  return `L ${breakX + (index % 2 === 0 ? -1 : 1) * L * 0.008} ${y}`;
                }).join(' ')}`}
                fill="none"
                stroke={COLORS.red}
                strokeWidth={u * 2}
                opacity={0.75}
              />
              <ellipse cx={breakX} cy={0} rx={L * 0.03} ry={H * 0.2} fill={COLORS.red} opacity={0.08 + pulse * 0.05} />
            </g>
          </>
        ) : (
          <g>
            {renderHull()}
            {renderFlooding()}
          </g>
        )}

        {/* competing forensic account */}
        {state.alt_track_hull_state && (
          <g transform={`translate(0 ${-H * 0.16})`} opacity={0.9}>
            <path
              d={hull}
              fill="none"
              stroke={COLORS.cyan}
              strokeWidth={u * 1.6}
              strokeDasharray={`${u * 8} ${u * 5}`}
              opacity={0.85}
            />
            <text x={L * 0.94} y={-deckH - H * 0.62} textAnchor="end" fontSize={u * 12} fill={COLORS.cyan} fontFamily={FONT_MONO} letterSpacing="0.04em">
              COMPETING ACCOUNT · {truncate(state.alt_track_label ?? 'ALTERNATE RECONSTRUCTION', 42)}
            </text>
            <text x={L * 0.94} y={-deckH - H * 0.5} textAnchor="end" fontSize={u * 11} fill={COLORS.cyan} opacity={0.7} fontFamily={FONT_MONO}>
              {state.alt_track_hull_state.toUpperCase()}
            </text>
          </g>
        )}
      </g>

      {/* translucent water in front of submerged hull */}
      <rect x={minX} y={0} width={viewW} height={viewH + top} fill="url(#waterGradient)" opacity={0.45} pointerEvents="none" />

      <text x={minX + u * 10} y={top + u * 14} fontSize={u * 12} fill={COLORS.textDim} fontFamily={FONT_MONO} letterSpacing="0.05em">
        PITCH {pitch.toFixed(1)}° {pitch < -0.5 ? '· BOW DOWN' : pitch > 0.5 ? '· BOW UP' : '· LEVEL'}
      </text>
      <text x={minX + viewW - u * 10} y={top + u * 14} textAnchor="end" fontSize={u * 12} fill={COLORS.textDim} fontFamily={FONT_MONO}>
        {state.hull_state.toUpperCase()} · {state.flooded_compartments.length} FLOODED
      </text>
    </svg>
  );
}

function AircraftSideProfile({
  state,
  profile,
  replay,
  width,
  height,
  frame,
}: {
  state: ForensicState;
  profile: StructureProfile;
  replay: ForensicReplay;
  width: number;
  height: number;
  frame: number;
}) {
  const L = Math.max(10, profile.length_m);
  const keypoints = forensicKeyPoints(replay);
  const maxAltitude = Math.max(80, ...keypoints.map((point) => point.altitude_m ?? 0));
  const maxAlt = Math.max(120, maxAltitude * 1.12);
  const aspect = width / Math.max(1, height);
  const viewH = maxAlt * 1.32;
  const viewW = viewH * aspect;
  const top = -maxAlt * 1.08;
  const u = viewH / Math.max(1, height);
  const trackLeft = viewW * 0.06;
  const trackWidth = viewW * 0.88;
  const xAtTime = (timestamp: number) => trackLeft + forensicCompressedXFrac(keypoints, timestamp) * trackWidth;
  const planeX = xAtTime(state.t);
  const planeY = -state.altitude_m;
  const planeScale = Math.max(2.5, (viewW * 0.07) / L);
  const past = keypoints
    .filter((point) => point.t <= state.t)
    .map((point) => ({ x: xAtTime(point.t), alt: point.altitude_m ?? 0 }));
  past.push({ x: planeX, alt: state.altitude_m });
  const trail = past.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${-point.alt}`).join(' ');
  const pitch = state.pitch_deg;

  return (
    <svg width="100%" height="100%" viewBox={`0 ${top} ${viewW} ${viewH}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="waterGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#17607a" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#04151e" stopOpacity={0.2} />
        </linearGradient>
      </defs>
      <rect x={0} y={top} width={viewW} height={viewH} fill="#030a0d" />
      {Array.from({ length: 5 }, (_, index) => {
        const altitude = (maxAlt / 4) * index;
        return (
          <g key={index}>
            <line x1={0} y1={-altitude} x2={viewW} y2={-altitude} stroke={COLORS.gridMinor} strokeWidth={u * 0.8} strokeDasharray={`${u * 3} ${u * 5}`} />
            <text x={u * 8} y={-altitude - u * 4} fontSize={u * 11} fill={COLORS.textFaint} fontFamily={FONT_MONO}>
              {Math.round(altitude)} m
            </text>
          </g>
        );
      })}
      <WaterSurface minX={0} width={viewW} top={top} bottom={viewH + top} u={u} frame={frame} />

      <path d={trail} fill="none" stroke={COLORS.cyan} strokeWidth={u * 1.6} strokeDasharray={`${u * 6} ${u * 5}`} opacity={0.55} />
      <line x1={planeX} y1={planeY} x2={planeX} y2={0} stroke={COLORS.cyan} strokeOpacity={0.35} strokeWidth={u * 1} strokeDasharray={`${u * 3} ${u * 4}`} />
      <circle cx={planeX} cy={0} r={u * 4} fill="none" stroke={COLORS.cyan} strokeOpacity={0.4} strokeWidth={u * 1.2} />

      {/* Aircraft side profile faces +X (nose RIGHT, tail LEFT): the flight
          path runs left → right, and rotate(-pitch) lifts the nose for
          positive pitch (climb / flare). */}
      <g transform={`translate(${planeX} ${planeY}) rotate(${-pitch}) scale(${planeScale})`}>
        <path
          d={`M ${L * 0.5} 0
              C ${L * 0.45} ${-L * 0.03} ${L * 0.36} ${-L * 0.052} ${L * 0.22} ${-L * 0.058}
              L ${-L * 0.18} ${-L * 0.06}
              L ${-L * 0.42} ${-L * 0.075}
              L ${-L * 0.5} ${-L * 0.02}
              L ${-L * 0.5} ${L * 0.02}
              L ${-L * 0.42} ${L * 0.05}
              L ${-L * 0.16} ${L * 0.05}
              C ${L * 0.1} ${L * 0.052} ${L * 0.4} ${L * 0.038} ${L * 0.5} 0 Z`}
          fill="#cfe0e8"
          stroke="#f4fbff"
          strokeWidth={(u * 0.8) / planeScale}
        />
        {/* vertical stabiliser swept up on the LEFT (tail) */}
        <path d={`M ${-L * 0.3} ${-L * 0.05} L ${-L * 0.46} ${-L * 0.3} L ${-L * 0.32} ${-L * 0.3} L ${-L * 0.16} ${-L * 0.05} Z`} fill="#9fb4bf" />
        {/* horizontal tailplane */}
        <path d={`M ${-L * 0.38} 0 L ${-L * 0.49} ${L * 0.1} L ${-L * 0.42} ${L * 0.1} L ${-L * 0.3} 0 Z`} fill="#8da2ad" />
        {/* wing + engine midships */}
        <path d={`M ${-L * 0.04} ${-L * 0.02} L ${L * 0.02} ${L * 0.18} L ${L * 0.12} ${L * 0.18} L ${L * 0.08} ${-L * 0.02} Z`} fill="#9fb4bf" />
        <ellipse cx={L * 0.06} cy={L * 0.12} rx={L * 0.055} ry={L * 0.026} fill="#5d707b" stroke="#c9dbe4" strokeWidth={(u * 0.6) / planeScale} />
        {/* cockpit windshield at the nose */}
        <path d={`M ${L * 0.36} ${-L * 0.048} L ${L * 0.47} ${-L * 0.012} L ${L * 0.4} ${-L * 0.004} Z`} fill="#2a4a5a" opacity={0.95} />
        <circle cx={-L * 0.47} cy={0} r={L * 0.018} fill="#2a4a5a" />
      </g>

      <text x={viewW - u * 10} y={top + u * 14} textAnchor="end" fontSize={u * 12} fill={COLORS.textDim} fontFamily={FONT_MONO}>
        ALT {state.altitude_m.toFixed(0)} m · PITCH {pitch.toFixed(1)}° · {pitch > 2 ? 'FLARE' : pitch < -2 ? 'GLIDE' : 'LEVEL'}
      </text>
    </svg>
  );
}

function BridgeSideProfile({
  state,
  profile,
  width,
  height,
  frame,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  frame: number;
  hazardLabel: string;
}) {
  const L = profile.length_m;
  const H = Math.max(10, profile.height_m);
  const aspect = width / Math.max(1, height);
  const viewW = L * 1.55;
  const viewH = viewW / aspect;
  const minX = -L * 0.16;
  const top = -viewH * 0.7;
  const u = viewH / Math.max(1, height);
  const waterLine = 0;
  const pierX = L * 0.78;
  const spanY = -H * 0.95;
  const collapsed = state.bridge_span_collapsed;
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.3);
  const lightsOn = state.lights_on;
  const anchorDropped = /anchor|ground|chain|allision|contact|collision/i.test(state.label) || collapsed;
  const distToHazard = Math.hypot((state.hazard_x_m ?? 0) - state.close_x_m, (state.hazard_y_m ?? 0) - state.close_y_m);
  const approachOffset = collapsed ? 0 : Math.min(L * 0.58, distToHazard * 0.55);
  const shipBowX = pierX - H * 0.02;
  const deckH = H * 0.42;
  const draft = H * 0.22;

  return (
    <svg width="100%" height="100%" viewBox={`${minX} ${top} ${viewW} ${viewH}`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="waterGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#17607a" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#04151e" stopOpacity={0.2} />
        </linearGradient>
        <linearGradient id="shipHullBridge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b3b44" />
          <stop offset="100%" stopColor="#0e181d" />
        </linearGradient>
        <radialGradient id="impactGlowSide">
          <stop offset="0%" stopColor="#ffd2a1" stopOpacity={0.85} />
          <stop offset="35%" stopColor="#ff9f45" stopOpacity={0.4} />
          <stop offset="100%" stopColor="#ff7a2e" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={minX} y={top} width={viewW} height={viewH} fill="#030a0d" />
      <WaterSurface minX={minX} width={viewW} top={top} bottom={viewH + top} u={u} frame={frame} />

      {/* bridge span + piers */}
      <g>
        <rect x={pierX - H * 0.12} y={waterLine - H * 0.2} width={H * 0.24} height={H * 1.2} fill="#4a3f31" stroke="#8a7354" strokeWidth={u * 1} />
        <rect x={pierX - H * 0.2} y={spanY - H * 0.12} width={H * 0.4} height={H * 0.3} fill="#6d5b42" stroke="#a89070" strokeWidth={u * 0.8} />
        <text x={pierX} y={waterLine + H * 0.55} textAnchor="middle" fontSize={u * 11.5} fill="#c9a45f" fontFamily={FONT_MONO}>
          {hazardLabel}
        </text>

        {!collapsed ? (
          <g>
            <rect x={minX + viewW * 0.05} y={spanY - H * 0.06} width={viewW * 0.9} height={H * 0.12} fill="#8a7040" opacity={0.5} />
            <line x1={minX + viewW * 0.05} y1={spanY - H * 0.06} x2={minX + viewW * 0.95} y2={spanY - H * 0.06} stroke="#c9a45f" strokeWidth={u * 1.4} />
            <line x1={minX + viewW * 0.05} y1={spanY + H * 0.06} x2={minX + viewW * 0.95} y2={spanY + H * 0.06} stroke="#c9a45f" strokeWidth={u * 1.4} />
            {Array.from({ length: 34 }, (_, index) => {
              const x = minX + viewW * 0.05 + (index * viewW * 0.9) / 33;
              return <line key={index} x1={x} y1={spanY - H * 0.06} x2={x + H * 0.09} y2={spanY + H * 0.06} stroke="#a8844a" strokeWidth={u * 0.7} opacity={0.75} />;
            })}
          </g>
        ) : (
          <g>
            {[-1, 1].map((side) => (
              <g key={side} transform={`rotate(${side * 22} ${pierX + side * H * 0.35} ${spanY})`}>
                <rect
                  x={pierX + side * H * 0.2 - (side > 0 ? 0 : H * 0.9)}
                  y={spanY - H * 0.06}
                  width={H * 0.9}
                  height={H * 0.12}
                  fill="#7d5f30"
                  opacity={0.75}
                />
                <line x1={pierX + side * H * 0.2} y1={spanY - H * 0.06} x2={pierX + side * H * 1.1} y2={spanY - H * 0.06} stroke="#c9a45f" strokeWidth={u * 1.2} />
                <line x1={pierX + side * H * 0.2} y1={spanY + H * 0.06} x2={pierX + side * H * 1.1} y2={spanY + H * 0.06} stroke="#c9a45f" strokeWidth={u * 1.2} />
              </g>
            ))}
            {Array.from({ length: 7 }, (_, index) => (
              <rect
                key={index}
                x={pierX - H * 0.5 + index * H * 0.18}
                y={waterLine - H * 0.04 - (index % 3) * H * 0.05}
                width={H * 0.12}
                height={H * 0.05}
                fill="#6b5026"
                opacity={0.8}
                transform={`rotate(${index * 13} ${pierX} ${waterLine})`}
              />
            ))}
            <circle cx={pierX} cy={spanY} r={H * (0.5 + pulse * 0.15)} fill="url(#impactGlowSide)" opacity={0.85} />
          </g>
        )}
      </g>

      {/* container ship bow · bow points right, so negate pitch to keep -pitch = bow down */}
      <g transform={`translate(${-approachOffset} 0) rotate(${-state.pitch_deg} ${shipBowX} 0)`}>
        <path
          d={[
            `M ${minX - L * 0.05} ${-deckH}`,
            `L ${shipBowX - L * 0.08} ${-deckH}`,
            `C ${shipBowX - L * 0.02} ${-deckH * 0.9} ${shipBowX} ${-deckH * 0.3} ${shipBowX} ${draft * 0.2}`,
            `C ${shipBowX} ${draft * 0.7} ${shipBowX - L * 0.03} ${draft} ${shipBowX - L * 0.1} ${draft}`,
            `L ${minX - L * 0.05} ${draft}`,
            'Z',
          ].join(' ')}
          fill="url(#shipHullBridge)"
          stroke="#5c727e"
          strokeWidth={u * 1.2}
        />
        <rect x={minX - L * 0.05} y={-deckH - H * 0.2} width={L * 0.4} height={H * 0.2} fill="#9fb0b9" fillOpacity={lightsOn ? 0.9 : 0.45} stroke="#d7e3e8" strokeOpacity={0.3} strokeWidth={u * 0.6} />
        {Array.from({ length: 10 }, (_, index) => (
          <rect
            key={index}
            x={minX + L * 0.02 + index * L * 0.035}
            y={-deckH - H * 0.16}
            width={L * 0.026}
            height={H * 0.11}
            fill={['#b05c3b', '#3f7f86', '#8f7a3d', '#5d6f8a'][index % 4]}
            opacity={lightsOn ? 0.8 : 0.45}
          />
        ))}
        {Array.from({ length: 9 }, (_, index) => (
          <circle
            key={index}
            cx={minX + L * 0.08 + index * L * 0.045}
            cy={-deckH * 0.4}
            r={u * 1.6}
            fill={lightsOn ? '#ffd27a' : '#142029'}
            opacity={lightsOn ? 0.95 : 0.8}
          />
        ))}
        {anchorDropped && (
          <g stroke={COLORS.amber} strokeWidth={u * 1.3} opacity={0.9}>
            <line x1={shipBowX - L * 0.07} y1={-deckH * 0.2} x2={shipBowX - L * 0.1} y2={waterLine + H * 0.75} strokeDasharray={`${u * 3} ${u * 2}`} />
            <circle cx={shipBowX - L * 0.1} cy={waterLine + H * 0.75} r={u * 2.4} fill={COLORS.amber} />
          </g>
        )}
        {!lightsOn && (
          <g transform={`translate(${shipBowX - L * 0.28} ${-deckH - H * 0.44})`}>
            <rect x={-u * 56} y={-u * 10} width={u * 112} height={u * 17} rx={u * 3} fill="#1b0e0c" stroke={COLORS.red} strokeWidth={u} opacity={0.95} />
            <text textAnchor="middle" y={u * 2.2} fontSize={u * 9.5} fontWeight={700} fill={COLORS.red} fontFamily={FONT_MONO}>
              BLACKOUT · NO POWER
            </text>
          </g>
        )}
        {collapsed && (
          <circle cx={shipBowX} cy={-H * 0.25} r={H * (0.32 + pulse * 0.1)} fill="url(#impactGlowSide)" opacity={0.9} />
        )}
      </g>

      <text x={minX + u * 10} y={top + u * 14} fontSize={u * 12} fill={lightsOn ? COLORS.textDim : COLORS.red} fontFamily={FONT_MONO}>
        {lightsOn ? 'POWER ON' : 'BLACKOUT · POWER OFF'} · {collapsed ? 'SPAN COLLAPSED' : `DIST ${distToHazard.toFixed(0)} m`}
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Sidebar · telemetry                                                */
/* ------------------------------------------------------------------ */

function TelemetryPanel({ state, profile, height }: { state: ForensicState; profile: StructureProfile; height: number }) {
  const funnels = state.funnels_standing ?? profile.funnel_or_engine_count;
  const hullColor =
    state.hull_state === 'intact'
      ? COLORS.green
      : state.hull_state === 'splitting'
        ? COLORS.amber
        : COLORS.red;
  const floodedNames = state.flooded_compartments
    .map((id) => profile.compartments.find((compartment) => compartment.id === id)?.label ?? id)
    .slice(0, 4);

  return (
    <Panel style={{ width: '100%', height, display: 'flex', flexDirection: 'column' }} accent={COLORS.amber}>
      <div style={{ padding: '11px 14px 10px', flex: 'none' }}>
        <SectionLabel
          color={COLORS.amber}
          right={
            <span style={{ fontFamily: FONT_MONO, fontSize: 10, color: COLORS.textFaint, letterSpacing: 1.2 }}>
              STEP {state.index + 1} · LIVE
            </span>
          }
        >
          Forensic telemetry
        </SectionLabel>
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          padding: '0 14px 12px',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gridAutoRows: 'min-content',
          columnGap: 14,
          rowGap: 9,
        }}
      >
        <Metric label="Pitch" value={`${state.pitch_deg.toFixed(1)}°`} color={Math.abs(state.pitch_deg) > 5 ? COLORS.amber : COLORS.text} />
        <Metric label="Roll" value={`${state.roll_deg.toFixed(1)}°`} color={Math.abs(state.roll_deg) > 5 ? COLORS.amber : COLORS.text} />
        <Metric label="Hull state" value={state.hull_state.toUpperCase()} color={hullColor} />
        <Metric label="Lights" value={state.lights_on ? 'ON' : 'OUT'} color={state.lights_on ? COLORS.amber : COLORS.textFaint} />
        <Metric
          label={profile.kind === 'ship' ? 'Funnels' : 'Engines'}
          value={`${Math.round(funnels)} / ${profile.funnel_or_engine_count}`}
          color={funnels < profile.funnel_or_engine_count ? COLORS.orange : COLORS.text}
        />
        <Metric label="Lifeboats" value={`${Math.floor(state.lifeboats_launched)} LAUNCHED`} color={state.lifeboats_launched > 0 ? COLORS.green : COLORS.textDim} />
        <div style={{ gridColumn: '1 / -1' }}>
          <Metric label="Flood level" value={formatPercent(state.flood_level_frac, 0)} color={COLORS.cyan} />
          <div style={{ marginTop: 4 }}>
            <ProgressBar value={state.flood_level_frac} color={COLORS.cyan} height={4} />
          </div>
        </div>
        <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
          <div style={{ fontFamily: FONT_MONO, fontSize: 9.5, letterSpacing: 1.4, color: COLORS.textFaint, textTransform: 'uppercase' }}>
            Flooded compartments · {state.flooded_compartments.length}
          </div>
          <div
            style={{
              marginTop: 4,
              fontFamily: FONT_MONO,
              fontSize: 10.5,
              lineHeight: 1.35,
              color: state.flooded_compartments.length ? COLORS.cyan : COLORS.textDim,
              height: 42,
              overflow: 'hidden',
            }}
          >
            {state.flooded_compartments.length === 0
              ? 'HULL WATERTIGHT · NO COMPARTMENTS FLOODED'
              : `${floodedNames.join(' · ')}${state.flooded_compartments.length > floodedNames.length ? ` +${state.flooded_compartments.length - floodedNames.length}` : ''}`}
          </div>
        </div>
      </div>
    </Panel>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: FONT_MONO, fontSize: 9.5, letterSpacing: 1.3, color: COLORS.textFaint, textTransform: 'uppercase' }}>
        {label}
      </div>
      <div
        style={{
          fontFamily: FONT_MONO,
          fontSize: 14,
          fontWeight: 700,
          color,
          marginTop: 2,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {value}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sidebar · contradiction / competing accounts                       */
/* ------------------------------------------------------------------ */

function DisputeCard({ state, scene }: { state: ForensicState; scene: SceneGraph }) {
  const relevant =
    scene.contradictions.find((item) => state.eventId != null && item.event_ids.includes(state.eventId)) ??
    scene.contradictions[0] ??
    null;
  const alt = state.alt_track_hull_state;
  const color = alt ? COLORS.cyan : relevant ? COLORS.red : COLORS.green;

  return (
    <Panel style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }} accent={color}>
      <div style={{ padding: '11px 14px 8px', flex: 'none' }}>
        <SectionLabel
          color={color}
          right={
            <span style={{ fontFamily: FONT_MONO, fontSize: 10, color: COLORS.textFaint }}>
              {alt ? (alt === state.hull_state ? 'WATCH' : 'DISPUTED') : relevant ? 'OPEN' : 'CLEAR'}
            </span>
          }
        >
          {alt ? 'Competing accounts' : 'Contradiction alert'}
        </SectionLabel>
      </div>

      {alt ? (
        <div style={{ flex: 1, minHeight: 0, padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 7, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 9.5, letterSpacing: 1.2, color: COLORS.textFaint }}>RECONSTRUCTION</span>
            <Chip color={state.hull_state === 'intact' ? COLORS.green : COLORS.red}>{state.hull_state.toUpperCase()}</Chip>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 9.5, letterSpacing: 1.2, color: COLORS.cyan }}>OFFICERS' ACCOUNT</span>
            <Chip color={COLORS.cyan}>{alt.toUpperCase()}</Chip>
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.35, color: COLORS.text, height: 54, overflow: 'hidden', marginTop: 2 }}>
            {alt === state.hull_state
              ? `Both accounts agree the hull is ${alt} at this instant; the officers' account denies the breakup that follows.`
              : `The accounts diverge: the reconstruction shows the hull ${state.hull_state}, the officers describe it as ${alt}.`}
          </div>
          <div style={{ fontSize: 11, lineHeight: 1.3, color: COLORS.textDim, height: 32, overflow: 'hidden' }}>
            {state.alt_track_label ?? 'A second account reconstructs this moment differently.'}
          </div>
          <div style={{ fontFamily: FONT_MONO, fontSize: 9.5, lineHeight: 1.4, color: COLORS.textFaint, borderTop: `1px solid ${COLORS.border}`, paddingTop: 6 }}>
            BOTH HULL STATES ARE OVERLAID IN STAGE B · DASHED CYAN = COMPETING ACCOUNT
          </div>
        </div>
      ) : relevant ? (
        <div style={{ flex: 1, minHeight: 0, padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 7, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 9.5, letterSpacing: 1.4, color: COLORS.red, fontWeight: 700 }}>CONTRADICTION DETECTED</span>
            <Chip color={relevant.severity === 'critical' ? COLORS.red : COLORS.amber}>{relevant.severity}</Chip>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: COLORS.text, lineHeight: 1.25, maxHeight: 36, overflow: 'hidden' }}>{relevant.topic}</div>
          <div style={{ fontSize: 11, lineHeight: 1.35, color: COLORS.textDim, height: 58, overflow: 'hidden' }}>{truncate(relevant.description, 150)}</div>
          <div style={{ fontFamily: FONT_MONO, fontSize: 9.5, color: COLORS.textFaint, borderTop: `1px solid ${COLORS.border}`, paddingTop: 6, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <span>TRACKS {relevant.track_ids.slice(0, 3).join(' · ')}</span>
            {relevant.discrepancy_time_s != null && <span>ΔT {relevant.discrepancy_time_s}s</span>}
            {relevant.discrepancy_distance_m != null && <span>ΔD {relevant.discrepancy_distance_m}m</span>}
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, padding: '0 14px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
          <div style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1.6, color: COLORS.green }}>✓ NO CROSS-ACCOUNT DISPUTE</div>
          <div style={{ fontSize: 11.5, lineHeight: 1.4, color: COLORS.textDim }}>All accounts agree at this forensic step.</div>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Cinema subtitle ticker                                             */
/* ------------------------------------------------------------------ */

function CinemaTicker({
  state,
  scene,
  verifyResults,
  total,
}: {
  state: ForensicState;
  scene: SceneGraph;
  verifyResults: ReturnType<typeof verifyResultMap>;
  total: number;
}) {
  const citation = state.evidence[0];
  const result = verifyResults.get(`forensic_replay.keyframes[${state.index}].evidence[0]`);
  const status = normalizeStatus(result?.status);
  const verified = status === 'verified_exact' || status === 'verified_normalized';
  const statusColor = verified ? COLORS.green : status === 'missing' ? COLORS.textFaint : COLORS.amber;
  const quote = citation?.verbatim_quote ?? 'No citation recorded for this forensic step.';

  return (
    <Panel style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'stretch' }} accent={COLORS.cyan}>
      <div
        style={{
          width: 230,
          flex: 'none',
          borderRight: `1px solid ${COLORS.border}`,
          padding: '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div style={{ fontFamily: FONT_MONO, fontSize: 9.5, letterSpacing: 1.8, color: COLORS.textFaint }}>CURRENT EVENT</div>
          <div style={{ fontFamily: FONT_MONO, fontSize: 17, fontWeight: 700, color: COLORS.white, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {state.timeLabel}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: FONT_MONO, fontSize: 9.5, color: COLORS.cyan, border: `1px solid ${COLORS.cyan}55`, padding: '2px 6px' }}>
            STEP {state.index + 1}/{total}
          </span>
          <span style={{ fontFamily: FONT_MONO, fontSize: 9.5, color: COLORS.textFaint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {scene.case_meta.case_id}
          </span>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 0, padding: '11px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 5 }}>
        <div style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1.6, color: COLORS.amber, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {state.label}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 26, lineHeight: 0.8, color: COLORS.cyan, opacity: 0.5, fontFamily: 'Georgia, serif' }}>“</span>
          <div
            style={{
              fontSize: 15,
              lineHeight: 1.3,
              color: COLORS.text,
              maxHeight: 40,
              overflow: 'hidden',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
            }}
          >
            {quote}
          </div>
        </div>
      </div>

      <div
        style={{
          width: 270,
          flex: 'none',
          borderLeft: `1px solid ${COLORS.border}`,
          padding: '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 7,
        }}
      >
        <div style={{ fontFamily: FONT_MONO, fontSize: 10.5, color: COLORS.cyan, border: `1px solid ${COLORS.cyan}55`, backgroundColor: `${COLORS.cyan}12`, padding: '4px 8px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          [{citation?.doc_id ?? 'NO DOC'} | {citation?.loc ?? '—'}]
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 17,
              height: 17,
              borderRadius: '50%',
              border: `1.4px solid ${statusColor}`,
              color: statusColor,
              fontSize: 10,
              fontWeight: 700,
            }}
          >
            {verified ? '✓' : status === 'missing' ? '?' : '!'}
          </span>
          <span style={{ fontFamily: FONT_MONO, fontSize: 11, fontWeight: 700, letterSpacing: 1.4, color: statusColor }}>
            {verified ? 'VERIFIED' : status === 'loc_mismatch' ? 'LOC MISMATCH' : status === 'doc_mismatch' ? 'DOC MISMATCH' : 'UNVERIFIED'}
          </span>
        </div>
        <div style={{ fontFamily: FONT_MONO, fontSize: 9, letterSpacing: 0.6, color: COLORS.textFaint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {citation?.witness ? `SOURCE: ${citation.witness}` : `CORPUS ANCHOR: ${citation?.doc_id ?? 'n/a'}`}
        </div>
      </div>
    </Panel>
  );
}

/**
 * Interactive dual-stage forensic reconstruction for the web app.
 *
 * Stage A is a top-down close-up of the encounter (ship/iceberg, A320/birds,
 * Dali/Pier 17); Stage B is a longitudinal side-elevation cutaway (flooding,
 * breakup, glide profile, bridge collapse). Both are driven directly by the
 * playback clock, so scrubbing, event clicks and keyframe ticks update them in
 * real time. The visual language is ported from remotion/src/components/ForensicStage.tsx
 * and rendered in the app's own cockpit-glass palette.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent as ReactDragEvent, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import type {
  ForensicReplay,
  SceneGraph,
  StructureProfile,
} from '../types';
import {
  firstFloodPoint,
  forensicCompressedXFrac,
  forensicKeyPoints,
  forensicStateAt,
  forensicTrail,
  resolveHazardLabel,
  resolveVesselLabel,
  type ForensicState,
} from '../lib/forensicInterp';
import { formatMeters, formatPercent } from '../lib/format';
import { clamp, niceStep } from '../lib/map';

/* ------------------------------------------------------------------ */
/* Palette (mirrors web/src/styles.css)                                */
/* ------------------------------------------------------------------ */

const C = {
  bg: '#05080b',
  panel: '#0a0f14',
  raised: '#0e151c',
  border: '#1b2833',
  borderBright: '#2a3c49',
  text: '#d6e2ea',
  textDim: '#8296a5',
  textFaint: '#526572',
  cyan: '#4fd8ff',
  green: '#45e0a8',
  amber: '#ffc857',
  orange: '#ff9f45',
  red: '#ff5a6a',
  violet: '#b78cff',
  white: '#e8f7ff',
} as const;

const MONO = 'var(--mono)';

type AccountMode = 'primary' | 'compare';

interface ForensicStageViewProps {
  scene: SceneGraph;
  time: number;
  onSeek: (time: number, eventId?: string) => void;
  onDropFile?: (file: File) => void;
}

export function ForensicStageView({ scene, time, onSeek, onDropFile }: ForensicStageViewProps) {
  const replay = scene.forensic_replay;
  if (!replay || !(replay.keyframes?.length ?? 0)) {
    return (
      <div className="forensic-view forensic-empty">
        <div className="placeholder-title">NO FORENSIC REPLAY</div>
        <p className="placeholder-sub">This scene has no forensic_replay keyframes. Use the tactical map view.</p>
      </div>
    );
  }
  return <ForensicStageInner replay={replay} scene={scene} time={time} onSeek={onSeek} onDropFile={onDropFile} />;
}

function ForensicStageInner({
  replay,
  scene,
  time,
  onSeek,
  onDropFile,
}: {
  replay: ForensicReplay;
  scene: SceneGraph;
  time: number;
  onSeek: (time: number, eventId?: string) => void;
  onDropFile?: (file: File) => void;
}) {
  const points = useMemo(() => forensicKeyPoints(replay), [replay]);
  const state = useMemo(() => forensicStateAt(replay, time), [replay, time]);
  const trail = useMemo(() => forensicTrail(replay, time), [replay, time]);
  const hasAlt = useMemo(
    () => (replay.keyframes ?? []).some((keyframe) => keyframe.alt_track_hull_state != null),
    [replay],
  );
  const [accountMode, setAccountMode] = useState<AccountMode>('compare');
  const [selectedCompartment, setSelectedCompartment] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    // A new scene may not carry the same compartments.
    setSelectedCompartment(null);
  }, [replay]);

  const selected = replay.profile.compartments.find((item) => item.id === selectedCompartment) ?? null;

  const handleCompartment = useCallback(
    (id: string) => {
      setSelectedCompartment((current) => (current === id ? null : id));
      const fill = state.compartment_fill[id] ?? 0;
      if (fill <= 0.02) {
        const point = firstFloodPoint(replay, id);
        if (point) onSeek(point.t, point.event_id ?? undefined);
      }
    },
    [onSeek, replay, state.compartment_fill],
  );

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file && onDropFile) onDropFile(file);
  };

  const showAlt = accountMode === 'compare' && state.alt_track_hull_state != null;
  const hazardLabel = useMemo(
    () => resolveHazardLabel(scene, replay.profile, state),
    [scene, replay.profile, state],
  );
  const vesselLabel = useMemo(() => resolveVesselLabel(scene), [scene]);

  return (
    <div
      className={`forensic-view${dragOver ? ' drag-over' : ''}`}
      data-testid="forensic-view"
      onDragOver={(event) => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <div className="forensic-toolbar">
        <div className="forensic-step">
          <span className="forensic-step-index">
            STEP {state.index + 1}/{points.length}
          </span>
          <span className="forensic-step-time">{state.clockLabel}</span>
          <span className="forensic-step-label" title={state.label}>
            {state.label}
          </span>
        </div>
        <div className="forensic-toolbar-right">
          {hasAlt && (
            <>
              <span className={`alt-chip${state.alt_track_hull_state ? ' live' : ''}`} title={state.alt_track_label ?? undefined}>
                COMPETING · {state.alt_track_hull_state?.toUpperCase() ?? 'NO CLAIM NOW'}
              </span>
              <div className="account-toggle" role="group" aria-label="Forensic account to display">
                <button
                  type="button"
                  className={accountMode === 'primary' ? 'on' : ''}
                  onClick={() => setAccountMode('primary')}
                  aria-pressed={accountMode === 'primary'}
                >
                  Primary
                </button>
                <button
                  type="button"
                  className={accountMode === 'compare' ? 'on' : ''}
                  onClick={() => setAccountMode('compare')}
                  aria-pressed={accountMode === 'compare'}
                >
                  Compare
                </button>
              </div>
            </>
          )}
          <span className="forensic-kind-chip">{replay.profile.kind.replaceAll('_', ' ').toUpperCase()}</span>
        </div>
      </div>

      <div className="forensic-stages">
        <section className="forensic-stage" data-testid="forensic-stage-a">
          <StagePanel
            index="A"
            title="Top-down close-up · encounter view"
            accent={C.cyan}
            right={`${formatMeters(replay.profile.length_m)} STRUCTURE · ${replay.profile.compartments.length} COMPARTMENTS`}
          >
            <StageSurface>
              {({ width, height }) => (
                <TopDownStage
                  state={state}
                  profile={replay.profile}
                  width={width}
                  height={height}
                  closeBounds={replay.close_bounds_m ?? 500}
                  trail={trail}
                  hazardLabel={hazardLabel}
                />
              )}
            </StageSurface>
          </StagePanel>
        </section>

        <section className="forensic-stage" data-testid="forensic-stage-b">
          <StagePanel
            index="B"
            title="Longitudinal side-elevation · cross-section"
            accent={C.amber}
            right={`PITCH ${state.pitch_deg.toFixed(1)}° · ROLL ${state.roll_deg.toFixed(1)}°`}
          >
            <StageSurface>
              {({ width, height }) => (
                <SideProfile
                  state={state}
                  profile={replay.profile}
                  replay={replay}
                  width={width}
                  height={height}
                  showAlt={showAlt}
                  selectedCompartment={selectedCompartment}
                  onCompartment={handleCompartment}
                  hazardLabel={hazardLabel}
                  vesselLabel={vesselLabel}
                />
              )}
            </StageSurface>
          </StagePanel>
        </section>
      </div>

      <TelemetryBar state={state} profile={replay.profile} />

      {selected && (
        <div className="compartment-inspector" data-testid="compartment-inspector">
          <span className="compartment-id">{selected.id}</span>
          <span className="compartment-name">{selected.name}</span>
          <span className="compartment-detail">{selected.label}</span>
          <span className="compartment-fill">
            FILL {formatPercent(state.compartment_fill[selected.id] ?? 0, 0)}
          </span>
          <button type="button" className="compartment-close" onClick={() => setSelectedCompartment(null)} aria-label="Clear compartment selection">
            ×
          </button>
        </div>
      )}

      <div className="keyframe-rail" aria-label="Forensic keyframes">
        {points.map((point) => (
          <button
            key={`${point.index}-${point.t}`}
            type="button"
            className={`keyframe-tick${point.index === state.index ? ' active' : ''}${point.event_id ? ' linked' : ''}`}
            title={`${point.time} · ${point.label}`}
            onClick={() => onSeek(point.t, point.event_id ?? undefined)}
          >
            <span className="keyframe-dot" />
            <span className="keyframe-time">{point.time}</span>
          </button>
        ))}
      </div>

      {dragOver && <div className="forensic-drop-overlay">DROP .scene.json TO LOAD</div>}
      <span className="visually-hidden">{scene.case_meta.case_id}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chrome                                                              */
/* ------------------------------------------------------------------ */

function StagePanel({
  index,
  title,
  right,
  accent,
  children,
}: {
  index: string;
  title: string;
  right?: string;
  accent: string;
  children: ReactNode;
}) {
  return (
    <div className="stage-panel" style={{ borderTopColor: accent }}>
      <div className="stage-panel-head">
        <div className="stage-panel-title">
          <span className="stage-panel-index" style={{ background: accent }}>
            {index}
          </span>
          <span>{title}</span>
        </div>
        {right && <span className="stage-panel-right">{right}</span>}
      </div>
      <div className="stage-panel-body">{children}</div>
    </div>
  );
}

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize((current) =>
        Math.abs(current.width - width) < 0.5 && Math.abs(current.height - height) < 0.5
          ? current
          : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

function StageSurface({ children }: { children: (size: { width: number; height: number }) => ReactNode }) {
  const [ref, size] = useElementSize<HTMLDivElement>();
  return (
    <div ref={ref} className="stage-surface">
      {size.width > 40 && size.height > 40 ? children(size) : null}
    </div>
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
    <g transform={`translate(${x} ${y})`} opacity={0.9} aria-hidden="true">
      <circle r={r} fill="rgba(5,10,14,0.82)" stroke={C.border} strokeWidth={r * 0.035} />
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
            stroke={C.borderBright}
            strokeWidth={r * 0.035}
          />
        );
      })}
      <path d={`M0 ${-r * 0.6} L${r * 0.14} ${r * 0.14} L0 ${r * 0.02} L${-r * 0.14} ${r * 0.14} Z`} fill={C.red} />
      <text y={-r * 0.68} textAnchor="middle" fontSize={r * 0.32} fill={C.text} fontFamily={MONO}>
        N
      </text>
      <circle r={r * 0.05} fill={C.cyan} />
    </g>
  );
}

function CloseScaleBar({ x, y, view, u }: { x: number; y: number; view: CloseView; u: number }) {
  const length = niceStep(view.w * 0.16);
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <line x1={0} y1={0} x2={length} y2={0} stroke={C.textDim} strokeWidth={u * 1.6} />
      <line x1={0} y1={-u * 4} x2={0} y2={u * 4} stroke={C.textDim} strokeWidth={u * 1.6} />
      <line x1={length} y1={-u * 4} x2={length} y2={u * 4} stroke={C.textDim} strokeWidth={u * 1.6} />
      <text x={length / 2} y={-u * 7} textAnchor="middle" fontSize={u * 12} fill={C.textDim} fontFamily={MONO}>
        {formatMeters(length)}
      </text>
    </g>
  );
}

function SeaBackdrop({ view, u, rings = true, prefix }: { view: CloseView; u: number; rings?: boolean; prefix: string }) {
  const cx = view.minX + view.w * 0.5;
  const cy = view.minY + view.h * 0.5;
  return (
    <g aria-hidden="true">
      <rect x={view.minX} y={-(view.minY + view.h)} width={view.w} height={view.h} fill="#041016" />
      <rect x={view.minX} y={-(view.minY + view.h)} width={view.w} height={view.h} fill={`url(#${prefix}-seaGradient)`} />
      {rings &&
        [0.18, 0.32, 0.46, 0.6].map((fraction) => (
          <circle
            key={fraction}
            cx={cx}
            cy={-cy}
            r={Math.min(view.w, view.h) * fraction}
            fill="none"
            stroke={C.cyan}
            strokeOpacity={0.07}
            strokeWidth={u}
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
          stroke="#122029"
          strokeWidth={u * 0.8}
          strokeDasharray={`${u * 2} ${u * 6}`}
        />
      ))}
      {/* refined ocean caustic sheen */}
      {Array.from({ length: 5 }, (_, row) => {
        const yBase = view.minY + view.h * (0.14 + row * 0.18);
        const amp = view.h * (0.009 + row * 0.002);
        let sheen = `M ${view.minX} ${-yBase}`;
        for (let step = 1; step <= 28; step += 1) {
          const x = view.minX + (view.w * step) / 28;
          sheen += ` Q ${x - view.w / 56} ${-yBase + Math.sin(step * 1.4 + row) * amp} ${x} ${-yBase}`;
        }
        return (
          <path
            key={`sheen-${row}`}
            d={sheen}
            fill="none"
            stroke="#3b93aa"
            strokeOpacity={0.1 - row * 0.012}
            strokeWidth={u * (1.1 + row * 0.2)}
          />
        );
      })}
    </g>
  );
}

function Defs({ prefix }: { prefix: string }) {
  return (
    <defs>
      <linearGradient id={`${prefix}-seaGradient`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#06141b" />
        <stop offset="100%" stopColor="#02080b" />
      </linearGradient>
      <linearGradient id={`${prefix}-iceGradient`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#ffffff" stopOpacity={0.55} />
        <stop offset="100%" stopColor="#6fb6d3" stopOpacity={0.25} />
      </linearGradient>
      <linearGradient id={`${prefix}-hullGradient`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#25343d" />
        <stop offset="55%" stopColor="#17242b" />
        <stop offset="100%" stopColor="#0d171c" />
      </linearGradient>
    </defs>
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
  closeBounds,
  trail,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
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
      closeBounds={closeBounds}
      hazardLabel={hazardLabel}
    />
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
  label,
}: {
  x: number;
  y: number;
  size: number;
  u: number;
  label: string;
  phase?: number;
}) {
  const radii = [0.92, 1.24, 0.7, 1.36, 0.82, 1.12, 0.62, 1.28, 0.78, 1.05];
  const points = radii
    .map((radius, index) => {
      const angle = (index / radii.length) * Math.PI * 2;
      return `${Math.cos(angle) * radius * size},${Math.sin(angle) * radius * size * 0.72}`;
    })
    .join(' ');
  return (
    <g transform={`translate(${x} ${-y})`}>
      <ellipse rx={size * 1.9} ry={size * 1.4} fill={C.cyan} opacity={0.055} />
      <ellipse
        rx={size * 1.55}
        ry={size * 1.1}
        fill="none"
        stroke={C.cyan}
        strokeOpacity={0.28}
        strokeWidth={u * 1.2}
        strokeDasharray={`${u * 4} ${u * 6}`}
      />
      <polygon points={points} fill="#bfdae8" fillOpacity={0.92} stroke="#e8f7ff" strokeWidth={u * 1.2} />
      <polygon points={points} fill="url(#a-iceGradient)" opacity={0.85} />
      <path
        d={`M ${-size * 0.7} 0 L ${size * 0.1} ${-size * 0.5} L ${size * 0.55} ${size * 0.15}`}
        fill="none"
        stroke="#ffffff"
        strokeOpacity={0.4}
        strokeWidth={u * 0.8}
      />
      <text y={u * 4} textAnchor="middle" fontSize={u * 10.5} fontWeight={700} fill="#082430" fontFamily={MONO} letterSpacing="0.06em">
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
  closeBounds,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  closeBounds: number;
  hazardLabel: string;
}) {
  const L = profile.length_m;
  const B = profile.beam_or_span_m;
  const aspect = width / Math.max(1, height);
  // Fit the hull across the wide (and short) web panel instead of using a
  // square-ish half-extent that leaves the ship a speck in the middle. The
  // extent is heading-aware so a ship crossing the view diagonally is never
  // clipped by the short vertical axis.
  const rad = ((state.heading_deg + 90) * Math.PI) / 180;
  const extentY = Math.abs(L * Math.sin(rad)) + Math.abs(B * Math.cos(rad));
  const extentX = Math.abs(L * Math.cos(rad)) + Math.abs(B * Math.sin(rad));
  const preferredHalf = Math.max((extentY / 2) * 1.14, extentX / (1.7 * aspect), B * 2, 40);
  const view = closeView(state, closeBounds, width, height, preferredHalf);
  const u = view.u;
  const hull = shipHullPath(L, B);
  const hx = (fraction: number) => (fraction - 0.5) * L;
  const funnels = Math.max(0, profile.funnel_or_engine_count);
  const funnelFracs = funnels <= 1 ? [0.5] : Array.from({ length: funnels }, (_, i) => 0.33 + (i * 0.36) / (funnels - 1));
  const breachStart = state.breach_start_frac;
  const breachEnd = state.breach_end_frac;
  const pulse = 0.5 + 0.5 * Math.sin(state.t * 2.2);
  const launched = state.lifeboats_launched;

  return (
    <svg
      className="forensic-stage-svg"
      data-testid="forensic-stage-a-svg"
      width="100%"
      height="100%"
      viewBox={`${view.minX} ${-(view.minY + view.h)} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Top-down close-up of the ship encounter"
    >
      <Defs prefix="a" />
      <SeaBackdrop view={view} u={u} prefix="a" />

      <g transform={`translate(${state.close_x_m} ${-state.close_y_m}) rotate(${state.heading_deg + 90})`}>
        <g opacity={0.34} aria-hidden="true">
          {[-1, 1].map((side) => (
            <path
              key={side}
              d={`M ${hx(1)} ${side * B * 0.24} C ${hx(1) + L * 0.08} ${side * B * 0.28} ${hx(1) + L * 0.16} ${side * B * 0.55} ${hx(1) + L * 0.26} ${side * B * 0.95}`}
              fill="none"
              stroke={C.white}
              strokeOpacity={0.35}
              strokeWidth={u * 1.4}
              strokeLinecap="round"
            />
          ))}
          <path
            d={`M ${hx(0)} 0 Q ${hx(0) + L * 0.04} ${-B * 0.35} ${hx(0) + L * 0.14} ${-B * 0.8} M ${hx(0)} 0 Q ${hx(0) + L * 0.04} ${B * 0.35} ${hx(0) + L * 0.14} ${B * 0.8}`}
            fill="none"
            stroke={C.white}
            strokeOpacity={0.22}
            strokeWidth={u * 1.2}
            strokeLinecap="round"
          />
        </g>

        <path d={hull} fill="url(#a-hullGradient)" stroke="#4f6b78" strokeWidth={u * 1.3} />
        <path d={hull} fill="none" stroke={C.cyan} strokeOpacity={0.18} strokeWidth={u * 0.7} />

        <rect x={hx(0.08)} y={-B * 0.39} width={L * 0.86} height={B * 0.78} rx={B * 0.22} fill="#1b2931" stroke="#3c5460" strokeWidth={u * 0.8} />
        {[
          { x: 0.2, w: 0.1, y: 0.24, h: 0.5, fill: '#aebcc4' },
          { x: 0.32, w: 0.13, y: 0.2, h: 0.42, fill: '#93a4ad' },
          { x: 0.47, w: 0.14, y: 0.18, h: 0.38, fill: '#85979f' },
          { x: 0.63, w: 0.11, y: 0.16, h: 0.34, fill: '#76878f' },
          { x: 0.76, w: 0.1, y: 0.14, h: 0.3, fill: '#687980' },
        ].map((block, index) => (
          <g key={index}>
            <rect x={hx(block.x)} y={-B * block.y} width={L * block.w} height={B * block.h} rx={B * 0.05} fill={block.fill} fillOpacity={0.9} stroke="#d7e3e8" strokeOpacity={0.28} strokeWidth={u * 0.7} />
            <rect x={hx(block.x) + L * 0.008} y={-B * block.y + B * 0.04} width={L * block.w - L * 0.016} height={B * block.h - B * 0.08} fill="none" stroke="#26343b" strokeOpacity={0.5} strokeWidth={u * 0.6} />
          </g>
        ))}
        <rect x={hx(0.24)} y={-B * 0.48} width={L * 0.045} height={B * 0.96} rx={B * 0.06} fill="#c8d5db" stroke="#eef7fa" strokeOpacity={0.4} strokeWidth={u * 0.8} />

        {funnelFracs.map((fraction, index) => (
          <g key={index}>
            <ellipse cx={hx(fraction)} cy={0} rx={B * 0.11} ry={B * 0.085} fill={state.lights_on ? '#c58a4a' : '#6d4f2c'} stroke="#f0c28a" strokeOpacity={0.55} strokeWidth={u * 0.8} />
            <ellipse cx={hx(fraction)} cy={0} rx={B * 0.07} ry={B * 0.05} fill="#1a1d20" />
            <ellipse cx={hx(fraction)} cy={-B * 0.012} rx={B * 0.05} ry={B * 0.032} fill="#07090a" />
          </g>
        ))}

        <g stroke={C.cyan} strokeOpacity={0.32} strokeWidth={u * 0.8} strokeDasharray={`${u * 2.5} ${u * 3}`} aria-hidden="true">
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

        {breachStart != null && breachEnd != null && (
          <g>
            <line x1={hx(breachStart)} y1={-B * 0.48} x2={hx(breachEnd)} y2={-B * 0.48} stroke={C.red} strokeWidth={B * 0.07} strokeLinecap="round" opacity={0.55 + pulse * 0.35} />
            <line x1={hx(breachStart)} y1={-B * 0.48} x2={hx(breachEnd)} y2={-B * 0.48} stroke="#ffd0d5" strokeWidth={B * 0.018} strokeDasharray={`${B * 0.05} ${B * 0.04}`} opacity={0.9} />
          </g>
        )}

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
              <path d={`M ${-boatL / 2} 0 Q 0 ${-boatB} ${boatL / 2} 0 Q 0 ${boatB} ${-boatL / 2} 0 Z`} fill="#d9b26a" stroke="#6f5326" strokeWidth={u * 0.7} />
              <line x1={-boatL * 0.3} y1={0} x2={boatL * 0.3} y2={0} stroke="#8a6a35" strokeWidth={u * 0.6} />
              <circle cy={0} r={boatB * 0.35} fill="#ffd27a" opacity={0.9} />
            </g>
          );
        })}
      </g>

      {state.hazard_x_m != null && state.hazard_y_m != null && (
        <Iceberg x={state.hazard_x_m} y={state.hazard_y_m} size={Math.max(B * 0.76, 21)} u={u} label={hazardLabel} />
      )}

      <CompassRose x={view.minX + view.w - u * 52} y={-(view.minY + view.h) + u * 52} r={u * 30} />
      <CloseScaleBar x={view.minX + u * 18} y={-view.minY - u * 22} view={view} u={u} />
      <text x={view.minX + u * 18} y={-(view.minY + view.h) + u * 22} fontSize={u * 12} fill={C.textDim} fontFamily={MONO} letterSpacing="0.06em">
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
  closeBounds,
  trail,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  closeBounds: number;
  trail: Array<{ x: number; y: number }>;
  hazardLabel: string;
}) {
  const L = profile.length_m;
  const B = profile.beam_or_span_m;
  const view = closeView(state, closeBounds, width, height, Math.max(L * 3.2, 80));
  const u = view.u;
  // Fit the whole aircraft (nose, wings, engines, tail) inside the panel at any
  // heading. The old formula only looked at view.w, so on wide Stage A panels
  // the vertical wingspan/nose-tail extent overflowed and got cropped.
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
      className="forensic-stage-svg"
      data-testid="forensic-stage-a-svg"
      width="100%"
      height="100%"
      viewBox={`${view.minX} ${-(view.minY + view.h)} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Top-down close-up of the aircraft"
    >
      <Defs prefix="a" />
      <defs>
        <linearGradient id="a-planeGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#eaf6fb" />
          <stop offset="100%" stopColor="#8da9b8" />
        </linearGradient>
      </defs>
      <SeaBackdrop view={view} u={u} rings={false} prefix="a" />

      {trail.length > 1 && <path d={trailPath} fill="none" stroke={C.cyan} strokeWidth={u * 1.6} strokeDasharray={`${u * 6} ${u * 5}`} opacity={0.5} />}

      <g transform={`translate(${state.close_x_m} ${-state.close_y_m}) rotate(${state.heading_deg + 90}) scale(${glyphScale})`}>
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
          fill="url(#a-planeGradient)"
          stroke="#f4fbff"
          strokeOpacity={0.65}
          strokeWidth={u * (1 / glyphScale)}
        />
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${-L * 0.02} ${side * B * 0.24})`}>
            <ellipse rx={L * 0.055} ry={B * 0.035} fill="#5d707b" stroke="#c9dbe4" strokeWidth={u * (0.7 / glyphScale)} />
            <ellipse cx={-L * 0.045} rx={L * 0.012} ry={B * 0.026} fill="#162027" />
          </g>
        ))}
        <path d={`M ${-L * 0.46} 0 L ${-L * 0.4} ${-B * 0.028} L ${-L * 0.4} ${B * 0.028} Z`} fill="#2a4a5a" opacity={0.9} />
        {Array.from({ length: 12 }, (_, index) => (
          <circle key={index} cx={-L * 0.34 + index * L * 0.05} cy={0} r={B * 0.006} fill="#2a4a5a" opacity={0.8} />
        ))}
      </g>

      {state.hazard_x_m != null && state.hazard_y_m != null && (
        <g transform={`translate(${state.hazard_x_m} ${-state.hazard_y_m})`}>
          {Array.from({ length: 9 }, (_, index) => {
            const angle = index * 2.1;
            const spread = Math.max(view.w * 0.05, B * 0.8);
            const bx = Math.cos(angle) * spread * (0.35 + (index % 3) * 0.28) + Math.sin(state.t * 0.8 + index) * u * 5;
            const by = Math.sin(angle) * spread * 0.5 + Math.cos(state.t * 0.9 + index) * u * 4;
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
          <text y={-Math.max(view.w * 0.055, B * 0.9)} textAnchor="middle" fontSize={u * 12} fill={C.amber} fontFamily={MONO}>
            {hazardLabel}
          </text>
        </g>
      )}

      <CompassRose x={view.minX + view.w - u * 52} y={-(view.minY + view.h) + u * 52} r={u * 30} />
      <CloseScaleBar x={view.minX + u * 18} y={-view.minY - u * 22} view={view} u={u} />
      <text x={view.minX + u * 18} y={-(view.minY + view.h) + u * 22} fontSize={u * 12} fill={C.textDim} fontFamily={MONO}>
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
  closeBounds,
  hazardLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  closeBounds: number;
  hazardLabel: string;
}) {
  const L = profile.length_m;
  const B = profile.beam_or_span_m;
  const aspect = width / Math.max(1, height);
  const rad = ((state.heading_deg + 90) * Math.PI) / 180;
  const extentY = Math.abs(L * Math.sin(rad)) + Math.abs(B * Math.cos(rad));
  const extentX = Math.abs(L * Math.cos(rad)) + Math.abs(B * Math.sin(rad));
  const preferredHalf = Math.max((extentY / 2) * 1.14, extentX / (1.7 * aspect), B * 1.6, 40);
  const view = closeView(state, closeBounds, width, height, preferredHalf);
  const u = view.u;
  const hx = (fraction: number) => (fraction - 0.5) * L;
  const lightsOn = state.lights_on;
  const pulse = 0.5 + 0.5 * Math.sin(state.t * 2);
  const anchorDropped = /anchor|allision|contact|collision/i.test(state.label) || state.bridge_span_collapsed;
  const hazardX = state.hazard_x_m ?? hx(0.95);
  const hazardY = state.hazard_y_m ?? 0;

  // close_x/close_y is the vessel's centre reference, while the pier is fixed
  // at hazard_x/hazard_y. At impact the centre coincides with the pier, so
  // offset the pier to the starboard-bow contact point instead.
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
      className="forensic-stage-svg"
      data-testid="forensic-stage-a-svg"
      width="100%"
      height="100%"
      viewBox={`${view.minX} ${-(view.minY + view.h)} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Top-down close-up of the vessel and ${hazardLabel}`}
    >
      <Defs prefix="a" />
      <defs>
        <linearGradient id="a-spanGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c9a45f" />
          <stop offset="100%" stopColor="#6b5026" />
        </linearGradient>
      </defs>
      <SeaBackdrop view={view} u={u} prefix="a" />

      {(() => {
        const spanHalf = Math.max(view.w, view.h) * 0.75;
        return (
          <g opacity={0.95} transform={`rotate(${state.heading_deg} ${pierX} ${-pierY})`}>
            <rect x={pierX - spanHalf} y={-pierY - B * 0.1} width={spanHalf * 2} height={B * 0.2} fill="url(#a-spanGradient)" opacity={0.22} />
            <line x1={pierX - spanHalf} y1={-pierY - B * 0.1} x2={pierX + spanHalf} y2={-pierY - B * 0.1} stroke="#c9a45f" strokeWidth={u * 1.4} />
            <line x1={pierX - spanHalf} y1={-pierY + B * 0.1} x2={pierX + spanHalf} y2={-pierY + B * 0.1} stroke="#c9a45f" strokeWidth={u * 1.4} />
            {Array.from({ length: 36 }, (_, index) => {
              const x = pierX - spanHalf + (index * spanHalf * 2) / 35;
              const broken = state.bridge_span_collapsed && Math.abs(x - pierX) < view.w * 0.09;
              if (broken) return null;
              return <line key={index} x1={x} y1={-pierY - B * 0.1} x2={x + view.w * 0.012} y2={-pierY + B * 0.1} stroke="#a8844a" strokeWidth={u * 0.7} opacity={0.7} />;
            })}
            {state.bridge_span_collapsed && (
              <g>
                {[-1, 1].map((side) => (
                  <g key={side} transform={`rotate(${side * 24} ${pierX + side * view.w * 0.09} ${-pierY})`}>
                    <rect
                      x={pierX + side * view.w * 0.09 - (side > 0 ? 0 : view.w * 0.09)}
                      y={-pierY - B * 0.08}
                      width={view.w * 0.09}
                      height={B * 0.16}
                      fill="#7d5f30"
                      opacity={0.8}
                    />
                  </g>
                ))}
                <circle cx={pierX} cy={-pierY} r={B * (0.5 + pulse * 0.2)} fill={C.orange} opacity={0.16} />
              </g>
            )}
          </g>
        );
      })()}

      <g transform={`translate(${pierX} ${-pierY})`}>
        <rect x={-B * 0.12} y={-B * 0.5} width={B * 0.24} height={B} fill="#4a3f31" stroke="#8a7354" strokeWidth={u} />
        <rect x={-B * 0.22} y={-B * 0.55} width={B * 0.44} height={B * 0.12} fill="#6d5b42" stroke="#a89070" strokeWidth={u * 0.8} />
        <text y={B * 0.72} textAnchor="middle" fontSize={u * 12} fill="#c9a45f" fontFamily={MONO}>
          {hazardLabel}
        </text>
      </g>

      {!lightsOn && (
        <g transform={`translate(${state.close_x_m} ${-state.close_y_m - B * 0.9})`}>
          <rect x={-u * 44} y={-u * 11} width={u * 88} height={u * 18} rx={u * 3} fill="#1b0e0c" stroke={C.red} strokeWidth={u * 0.9} opacity={0.92} />
          <text textAnchor="middle" y={u * 2} fontSize={u * 9.5} fontWeight={700} fill={C.red} fontFamily={MONO}>
            BLACKOUT
          </text>
        </g>
      )}

      <g transform={`translate(${state.close_x_m} ${-state.close_y_m}) rotate(${state.heading_deg + 90})`}>
        <path d={hull} fill="url(#a-hullGradient)" stroke="#58717d" strokeWidth={u * 1.2} />
        <rect x={hx(0.12)} y={-B * 0.4} width={L * 0.8} height={B * 0.8} rx={B * 0.08} fill="#1c2931" stroke="#3c5460" strokeWidth={u * 0.7} />
        {Array.from({ length: 22 }, (_, index) => {
          const x = hx(0.18 + (index % 11) * 0.062);
          const row = index < 11 ? -1 : 1;
          const colors = ['#b05c3b', '#3f7f86', '#8f7a3d', '#5d6f8a', '#a34d4d'];
          return <rect key={index} x={x} y={row * B * 0.3 - B * 0.09} width={L * 0.05} height={B * 0.18} fill={colors[index % colors.length]} fillOpacity={0.78} stroke="#10181c" strokeWidth={u * 0.5} />;
        })}
        {Array.from({ length: 26 }, (_, index) => {
          const x = hx(0.08 + index * 0.034);
          const side = index % 2 === 0 ? -1 : 1;
          return <circle key={index} cx={x} cy={side * B * 0.45} r={u * 2.2} fill={lightsOn ? '#ffd27a' : '#142029'} opacity={lightsOn ? 0.95 : 0.8} />;
        })}
        <rect x={hx(0.78)} y={-B * 0.3} width={L * 0.08} height={B * 0.6} rx={B * 0.04} fill="#aebcc4" stroke="#d7e3e8" strokeOpacity={0.4} strokeWidth={u * 0.7} />
        <g transform={`translate(${hx(0.09)} ${B * 0.18})`} stroke={anchorDropped ? C.amber : '#5e7480'} strokeWidth={u * 1.3} fill="none">
          <circle r={B * 0.05} />
          <line x1={0} y1={B * 0.05} x2={0} y2={B * 0.22} />
          <path d={`M ${-B * 0.08} ${B * 0.16} Q 0 ${B * 0.28} ${B * 0.08} ${B * 0.16}`} />
          {anchorDropped && <line x1={0} y1={B * 0.22} x2={-B * 0.1} y2={B * (0.3 + 0.5 * (0.5 + 0.5 * Math.sin(state.t * 0.6)))} strokeDasharray={`${u * 3} ${u * 3}`} />}
        </g>
      </g>

      <CompassRose x={view.minX + view.w - u * 52} y={-(view.minY + view.h) + u * 52} r={u * 30} />
      <CloseScaleBar x={view.minX + u * 18} y={-view.minY - u * 22} view={view} u={u} />
      <text x={view.minX + u * 18} y={-(view.minY + view.h) + u * 22} fontSize={u * 12} fill={C.textDim} fontFamily={MONO}>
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
  showAlt,
  selectedCompartment,
  onCompartment,
  hazardLabel,
  vesselLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  replay: ForensicReplay;
  width: number;
  height: number;
  showAlt: boolean;
  selectedCompartment: string | null;
  onCompartment: (id: string) => void;
  hazardLabel: string;
  vesselLabel: string;
}) {
  if (profile.kind === 'aircraft') {
    return (
      <AircraftSideProfile
        state={state}
        profile={profile}
        replay={replay}
        width={width}
        height={height}
        showAlt={showAlt}
        selectedCompartment={selectedCompartment}
        onCompartment={onCompartment}
      />
    );
  }
  if (profile.kind === 'bridge_channel') {
    return (
      <BridgeSideProfile
        state={state}
        profile={profile}
        width={width}
        height={height}
        selectedCompartment={selectedCompartment}
        onCompartment={onCompartment}
        hazardLabel={hazardLabel}
        vesselLabel={vesselLabel}
      />
    );
  }
  return (
    <ShipSideProfile
      state={state}
      profile={profile}
      width={width}
      height={height}
      showAlt={showAlt}
      selectedCompartment={selectedCompartment}
      onCompartment={onCompartment}
    />
  );
}

function WaterSurface({
  minX,
  width,
  bottom,
  u,
  phase,
  prefix,
}: {
  minX: number;
  width: number;
  bottom: number;
  u: number;
  phase: number;
  prefix: string;
}) {
  const waveY = -2 * u;
  const segments = 60;
  let path = `M ${minX} ${waveY}`;
  for (let index = 1; index <= segments; index += 1) {
    const x = minX + (index / segments) * width;
    const y = waveY + Math.sin(index * 0.7 + phase * 0.5) * u * 1.4;
    path += ` L ${x} ${y}`;
  }
  path += ` L ${minX + width} ${bottom} L ${minX} ${bottom} Z`;
  return (
    <g aria-hidden="true">
      <rect x={minX} y={0} width={width} height={Math.max(0, bottom)} fill="#04151e" opacity={0.72} />
      <path d={path} fill={`url(#${prefix}-waterGradient)`} opacity={0.9} />
      <line x1={minX} y1={0} x2={minX + width} y2={0} stroke={C.cyan} strokeOpacity={0.45} strokeWidth={u * 1.2} />
      <text x={minX + width - u * 10} y={-u * 8} textAnchor="end" fontSize={u * 11} fill={C.cyan} fontFamily={MONO} opacity={0.7}>
        WATERLINE
      </text>
    </g>
  );
}

function AttitudeIndicator({
  x,
  y,
  r,
  pitch,
  roll,
}: {
  x: number;
  y: number;
  r: number;
  pitch: number;
  roll: number;
}) {
  const pitchOffset = clamp(pitch, -60, 60) * (r / 90);
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <circle r={r} fill="rgba(4,10,14,0.85)" stroke={C.border} strokeWidth={r * 0.05} />
      <clipPath id={`attitude-${Math.round(x)}-${Math.round(y)}`}>
        <circle r={r * 0.86} />
      </clipPath>
      <g clipPath={`url(#attitude-${Math.round(x)}-${Math.round(y)})`} transform={`rotate(${-roll})`}>
        <rect x={-r} y={-r + pitchOffset} width={r * 2} height={r * 2} fill="#0b2733" />
        <rect x={-r} y={pitchOffset} width={r * 2} height={r * 2} fill="#3a2a12" />
        <line x1={-r} y1={pitchOffset} x2={r} y2={pitchOffset} stroke={C.amber} strokeWidth={r * 0.035} />
        {[-30, -15, 15, 30].map((value) => (
          <line
            key={value}
            x1={-r * 0.22}
            y1={pitchOffset - value * (r / 90)}
            x2={r * 0.22}
            y2={pitchOffset - value * (r / 90)}
            stroke={C.textDim}
            strokeWidth={r * 0.02}
            opacity={0.6}
          />
        ))}
      </g>
      <path d={`M ${-r * 0.42} 0 L ${-r * 0.14} ${-r * 0.1} L ${-r * 0.14} ${r * 0.1} Z`} fill={C.amber} />
      <path d={`M ${r * 0.42} 0 L ${r * 0.14} ${-r * 0.1} L ${r * 0.14} ${r * 0.1} Z`} fill={C.amber} />
      <circle r={r * 0.045} fill={C.white} />
      <text y={r * 1.22} textAnchor="middle" fontSize={r * 0.36} fill={C.textFaint} fontFamily={MONO}>
        P {pitch.toFixed(0)}° · R {roll.toFixed(0)}°
      </text>
    </g>
  );
}

function ShipSideProfile({
  state,
  profile,
  width,
  height,
  showAlt,
  selectedCompartment,
  onCompartment,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  showAlt: boolean;
  selectedCompartment: string | null;
  onCompartment: (id: string) => void;
}) {
  const L = profile.length_m;
  const H = Math.max(8, profile.height_m);
  const aspect = width / Math.max(1, height);
  const viewW = L * 1.16;
  const viewH = viewW / aspect;
  const minX = -L * 0.08;
  const top = -viewH * 0.55;
  const u = viewH / Math.max(1, height);
  const deckH = H * 0.5;
  const draft = Math.max(3, H * 0.26);
  const funnels = Math.max(0, profile.funnel_or_engine_count);
  const funnelStanding =
    state.funnels_standing ?? (state.hull_state === 'broken' || state.hull_state === 'collapsed' ? 0 : funnels);
  const lightsOn = state.lights_on;
  const splitting = state.hull_state === 'splitting' || state.hull_state === 'broken';
  const breakX = (state.break_frac ?? 0.55) * L;
  const sternAngle = state.stern_angle_deg ?? 0;
  const pitch = state.pitch_deg;
  const pulse = 0.5 + 0.5 * Math.sin(state.t * 2.4);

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

  const keyDown = (event: ReactKeyboardEvent, id: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onCompartment(id);
    }
  };

  const renderSection = (clipId?: string) => (
    <g clipPath={clipId ? `url(#${clipId})` : undefined}>
      <path d={hull} fill="url(#b-shipHull)" stroke="#5c727e" strokeWidth={u * 1.2} />
      <path d={hull} fill="none" stroke={C.cyan} strokeOpacity={0.16} strokeWidth={u * 0.6} />
      <line x1={L * 0.05} y1={-deckH} x2={L * 0.985} y2={-deckH} stroke="#8fa3ad" strokeWidth={u * 1.2} />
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
              fill={lightsOn ? '#c58a4a' : '#7a5830'}
              stroke="#f0c28a"
              strokeOpacity={0.6}
              strokeWidth={u * 0.8}
            />
            <rect x={baseX - fw * 0.42} y={baseY - fh - H * 0.05} width={fw * 0.84} height={H * 0.05} fill="#1b1d20" />
            <line x1={baseX - fw * 0.5} y1={baseY - fh * 0.25} x2={baseX + fw * 0.5} y2={baseY - fh * 0.25} stroke="#7c5124" strokeWidth={u * 0.7} />
          </g>
        );
      })}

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
      {!lightsOn && <rect x={L * 0.02} y={-deckH - H * 0.48} width={L * 0.96} height={deckH + draft + H * 0.2} fill="#02070a" opacity={0.22} />}

      <g stroke={C.cyan} strokeOpacity={0.38} strokeWidth={u * 0.8} strokeDasharray={`${u * 3} ${u * 3}`} aria-hidden="true">
        {profile.compartments.map((compartment) => (
          <line key={compartment.id} x1={compartment.x_start_frac * L} y1={-deckH} x2={compartment.x_start_frac * L} y2={draft} />
        ))}
        {profile.compartments.length > 0 && (
          <line x1={profile.compartments[profile.compartments.length - 1].x_end_frac * L} y1={-deckH} x2={profile.compartments[profile.compartments.length - 1].x_end_frac * L} y2={draft} />
        )}
      </g>

      {state.breach_start_frac != null && state.breach_end_frac != null && (
        <line
          x1={state.breach_start_frac * L}
          y1={draft * 0.9}
          x2={state.breach_end_frac * L}
          y2={draft * 0.9}
          stroke={C.red}
          strokeWidth={u * 4}
          strokeLinecap="round"
          opacity={0.5 + pulse * 0.4}
        />
      )}

      <g clipPath="url(#b-shipHullClip)">
        {profile.compartments.map((compartment) => {
          const fill = state.compartment_fill[compartment.id] ?? 0;
          if (fill <= 0.01) return null;
          const x = compartment.x_start_frac * L;
          const w = (compartment.x_end_frac - compartment.x_start_frac) * L;
          const waterTop = draft - fill * (draft + deckH);
          const waterH = draft - waterTop;
          return (
            <g key={compartment.id}>
              <rect x={x} y={waterTop} width={w} height={waterH} fill="url(#b-floodWater)" opacity={0.82} />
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

      {profile.compartments.map((compartment) => {
        const x = compartment.x_start_frac * L;
        const w = (compartment.x_end_frac - compartment.x_start_frac) * L;
        const selected = selectedCompartment === compartment.id;
        return (
          <g
            key={compartment.id}
            className="compartment-node"
            role="button"
            tabIndex={0}
            onClick={() => onCompartment(compartment.id)}
            onKeyDown={(event) => keyDown(event, compartment.id)}
            aria-label={`Compartment ${compartment.name}`}
          >
            <rect x={x} y={-deckH} width={w} height={draft + deckH} fill="transparent" />
            {selected && (
              <rect x={x} y={-deckH} width={w} height={draft + deckH} fill={C.cyan} fillOpacity={0.07} stroke={C.cyan} strokeWidth={u * 1.4} strokeDasharray={`${u * 4} ${u * 2}`} />
            )}
            {w > L * 0.045 && (
              <text x={x + w / 2} y={-deckH + u * 10} textAnchor="middle" fontSize={u * 12} fill={C.cyan} fillOpacity={0.75} fontFamily={MONO} pointerEvents="none">
                {compartment.id}
              </text>
            )}
            <title>
              {compartment.name} · {compartment.label} · fill {formatPercent(state.compartment_fill[compartment.id] ?? 0, 0)}
            </title>
          </g>
        );
      })}
    </g>
  );

  return (
    <svg
      className="forensic-stage-svg"
      data-testid="forensic-stage-b-svg"
      width="100%"
      height="100%"
      viewBox={`${minX} ${top} ${viewW} ${viewH}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Longitudinal side elevation of the ship"
    >
      <defs>
        <linearGradient id="b-waterGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#17607a" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#04151e" stopOpacity={0.2} />
        </linearGradient>
        <linearGradient id="b-shipHull" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b3b44" />
          <stop offset="100%" stopColor="#0e181d" />
        </linearGradient>
        <linearGradient id="b-floodWater" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#57c8ee" stopOpacity={0.8} />
          <stop offset="100%" stopColor="#0b5f82" stopOpacity={0.9} />
        </linearGradient>
        <clipPath id="b-shipHullClip">
          <path d={hull} />
        </clipPath>
        <clipPath id="b-bowSection">
          <rect x={-L} y={-viewH} width={breakX + L} height={viewH * 3} />
        </clipPath>
        <clipPath id="b-sternSection">
          <rect x={breakX} y={-viewH} width={L * 2} height={viewH * 3} />
        </clipPath>
      </defs>

      <rect x={minX} y={top} width={viewW} height={viewH} fill="#030a0d" />
      <WaterSurface minX={minX} width={viewW} bottom={viewH + top} u={u} phase={state.t} prefix="b" />

      <g transform={`translate(${L * 0.5} 0) scale(${fitScale}) translate(${-L * 0.5} 0) rotate(${pitch} ${L * 0.5} 0)`}>
        {splitting ? (
          <>
            <g>{renderSection('b-bowSection')}</g>
            <g transform={`rotate(${sternAngle} ${breakX} 0)`}>{renderSection('b-sternSection')}</g>
            <g aria-hidden="true">
              <path
                d={`M ${breakX} ${-deckH} ${Array.from({ length: 9 }, (_, index) => {
                  const y = -deckH + ((index + 1) * (draft + deckH)) / 9;
                  return `L ${breakX + (index % 2 === 0 ? -1 : 1) * L * 0.008} ${y}`;
                }).join(' ')}`}
                fill="none"
                stroke={C.red}
                strokeWidth={u * 2}
                opacity={0.75}
              />
              <ellipse cx={breakX} cy={0} rx={L * 0.03} ry={H * 0.2} fill={C.red} opacity={0.08 + pulse * 0.05} />
            </g>
          </>
        ) : (
          <g>{renderSection()}</g>
        )}

        {showAlt && state.alt_track_hull_state && (
          <g opacity={0.92} aria-label="Competing account ghost overlay">
            <path d={hull} fill="none" stroke="#021018" strokeWidth={u * 3.6} strokeDasharray={`${u * 8} ${u * 5}`} opacity={0.85} />
            <path d={hull} fill="none" stroke={C.cyan} strokeWidth={u * 1.7} strokeDasharray={`${u * 8} ${u * 5}`} opacity={0.9} />
            {state.alt_track_hull_state !== 'intact' && state.break_frac != null && (
              <line x1={state.break_frac * L} y1={-deckH} x2={state.break_frac * L} y2={draft} stroke={C.cyan} strokeWidth={u * 1.4} strokeDasharray={`${u * 3} ${u * 3}`} opacity={0.8} />
            )}
            <text x={L * 0.94} y={-deckH - H * 0.62} textAnchor="end" fontSize={u * 12} fill={C.cyan} fontFamily={MONO} letterSpacing="0.1em">
              COMPETING ACCOUNT · {truncateText(state.alt_track_label ?? 'ALTERNATE RECONSTRUCTION', 42)}
            </text>
            <text x={L * 0.94} y={-deckH - H * 0.5} textAnchor="end" fontSize={u * 11} fill={C.cyan} opacity={0.7} fontFamily={MONO}>
              {state.alt_track_hull_state.toUpperCase()}
            </text>
          </g>
        )}
      </g>

      <rect x={minX} y={0} width={viewW} height={viewH + top} fill="url(#b-waterGradient)" opacity={0.45} pointerEvents="none" />

      <text x={minX + u * 10} y={top + u * 14} fontSize={u * 12} fill={C.textDim} fontFamily={MONO} letterSpacing="0.05em">
        PITCH {pitch.toFixed(1)}° {pitch < -0.5 ? '· BOW DOWN' : pitch > 0.5 ? '· BOW UP' : '· LEVEL'}
      </text>
      <text x={minX + viewW - u * 10} y={top + u * 14} textAnchor="end" fontSize={u * 12} fill={C.textDim} fontFamily={MONO}>
        {state.hull_state.toUpperCase()} · {state.flooded_compartments.length} FLOODED
      </text>
      <AttitudeIndicator x={minX + viewW - u * 40} y={top + u * 58} r={u * 27} pitch={pitch} roll={state.roll_deg} />
    </svg>
  );
}

function AircraftSideProfile({
  state,
  profile,
  replay,
  width,
  height,
  showAlt,
  selectedCompartment,
  onCompartment,
}: {
  state: ForensicState;
  profile: StructureProfile;
  replay: ForensicReplay;
  width: number;
  height: number;
  showAlt: boolean;
  selectedCompartment: string | null;
  onCompartment: (id: string) => void;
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
  const insetW = viewW * 0.34;
  const insetH = viewH * 0.26;
  const insetX = viewW - insetW - u * 12;
  const insetY = top + u * 40;
  const insetOpacity = clamp(1 - state.altitude_m / 220, 0.35, 1);
  const keyDown = (event: ReactKeyboardEvent, id: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onCompartment(id);
    }
  };

  return (
    <svg
      className="forensic-stage-svg"
      data-testid="forensic-stage-b-svg"
      width="100%"
      height="100%"
      viewBox={`0 ${top} ${viewW} ${viewH}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Vertical glide profile of the aircraft"
    >
      <defs>
        <linearGradient id="b-waterGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#17607a" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#04151e" stopOpacity={0.2} />
        </linearGradient>
        <linearGradient id="b-fuselageGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e8f5fb" />
          <stop offset="100%" stopColor="#8fa8b5" />
        </linearGradient>
        <linearGradient id="b-horizonGlow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4fd8ff" stopOpacity={0} />
          <stop offset="100%" stopColor="#4fd8ff" stopOpacity={0.16} />
        </linearGradient>
      </defs>
      <rect x={0} y={top} width={viewW} height={viewH} fill="#030a0d" />
      <rect x={0} y={-maxAlt * 0.24} width={viewW} height={maxAlt * 0.24} fill="url(#b-horizonGlow)" pointerEvents="none" />
      {Array.from({ length: 5 }, (_, index) => {
        const altitude = (maxAlt / 4) * index;
        return (
          <g key={index}>
            <line x1={0} y1={-altitude} x2={viewW} y2={-altitude} stroke="#122029" strokeWidth={u * 0.8} strokeDasharray={`${u * 3} ${u * 5}`} />
            <text x={u * 8} y={-altitude - u * 4} fontSize={u * 11} fill={C.textFaint} fontFamily={MONO}>
              {Math.round(altitude)} m
            </text>
          </g>
        );
      })}
      <WaterSurface minX={0} width={viewW} bottom={viewH + top} u={u} phase={state.t} prefix="b" />

      <path d={trail} fill="none" stroke={C.cyan} strokeWidth={u * 1.6} strokeDasharray={`${u * 6} ${u * 5}`} opacity={0.55} />
      {/* faint full-trajectory guide so future keyframe nodes sit on a line */}
      <path
        d={keypoints
          .map((point, index) => {
            const x = xAtTime(point.t);
            const y = -(point.altitude_m ?? 0);
            return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
          })
          .join(' ')}
        fill="none"
        stroke={C.cyan}
        strokeWidth={u * 0.8}
        strokeDasharray={`${u * 2} ${u * 5}`}
        opacity={0.18}
      />
      {/* keyframe nodes along the altitude curve */}
      {keypoints.map((point, index) => {
        const x = xAtTime(point.t);
        const y = -(point.altitude_m ?? 0);
        const passed = point.t <= state.t + 1e-6;
        return (
          <g key={`kp-${index}`}>
            {passed && <circle cx={x} cy={y} r={u * 5} fill={C.cyan} opacity={0.08} />}
            <circle
              cx={x}
              cy={y}
              r={u * 2.2}
              fill={passed ? C.cyan : '#12303d'}
              stroke={C.cyan}
              strokeOpacity={passed ? 0.9 : 0.35}
              strokeWidth={u * 0.7}
            />
          </g>
        );
      })}
      <line x1={planeX} y1={planeY} x2={planeX} y2={0} stroke={C.cyan} strokeOpacity={0.35} strokeWidth={u} strokeDasharray={`${u * 3} ${u * 4}`} />
      <circle cx={planeX} cy={0} r={u * 4} fill="none" stroke={C.cyan} strokeOpacity={0.4} strokeWidth={u * 1.2} />

      {/* Aircraft side profile drawn facing +X (nose RIGHT, tail LEFT) so the
          flight path (left → right) reads nose-first and rotate(-pitch) lifts
          the nose for positive pitch (climb / flare). */}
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

      {/* ditching zoom / attitude inset */}
      <g opacity={insetOpacity}>
        <svg x={insetX} y={insetY} width={insetW} height={insetH} viewBox="0 0 200 64" preserveAspectRatio="xMidYMid meet">
          <rect x={0} y={0} width={200} height={64} fill="rgba(4,10,14,0.88)" stroke={C.border} strokeWidth={0.6} />
          <text x={6} y={9.5} fontSize={6.2} fill={C.textFaint} fontFamily={MONO} letterSpacing="0.06em">
            DITCHING ATTITUDE · ZOOM
          </text>
          <rect x={0} y={46} width={200} height={18} fill="#062330" opacity={0.9} />
          <line x1={0} y1={46} x2={200} y2={46} stroke={C.cyan} strokeWidth={0.7} opacity={0.6} />
          {/* Nose is on the RIGHT (+78), tail on the LEFT (-78). rotate(-pitch)
              lifts the nose and dips the aft cabin / tail into the water first
              during a positive-pitch flare. */}
          <g transform={`translate(100 38) rotate(${-pitch})`}>
            <path d="M 78 0 C 72 -3.6 64 -5 56 -5 L -52 -5 L -72 -7.5 L -78 -2 L -78 2 L -72 7.5 L -52 5 L 56 5 C 64 5 72 3.6 78 0 Z" fill="url(#b-fuselageGradient)" stroke="#eef8fc" strokeWidth={0.6} pointerEvents="none" />
            {/* one crisp vertical tail fin on the LEFT */}
            <path d="M -62 -5 L -72 -20 L -58 -20 L -48 -5 Z" fill="#9fb4bf" pointerEvents="none" />
            {/* cockpit windshield on the RIGHT */}
            <path d="M 56 -5 L 63 -9 L 69 -9 L 65 -5 Z" fill="#9fb4bf" pointerEvents="none" />
            <g>
              {profile.compartments.map((compartment) => {
                const x = 78 - compartment.x_end_frac * 156;
                const w = (compartment.x_end_frac - compartment.x_start_frac) * 156;
                const fill = state.compartment_fill[compartment.id] ?? 0;
                const waterTop = 5 - fill * 10;
                const selected = selectedCompartment === compartment.id;
                return (
                  <g
                    key={compartment.id}
                    className="compartment-node"
                    role="button"
                    tabIndex={0}
                    onClick={() => onCompartment(compartment.id)}
                    onKeyDown={(event) => keyDown(event, compartment.id)}
                  >
                    {fill > 0.01 && <rect x={x} y={waterTop} width={w} height={10} fill="#3da9cf" opacity={0.75} />}
                    <rect x={x} y={-5} width={w} height={10} fill={selected ? C.cyan : 'transparent'} fillOpacity={selected ? 0.2 : 0} stroke={selected ? C.cyan : C.cyan} strokeOpacity={selected ? 1 : 0.18} strokeWidth={0.35} />
                    <title>
                      {compartment.name} · fill {formatPercent(fill, 0)}
                    </title>
                  </g>
                );
              })}
            </g>
            {showAlt && state.alt_track_hull_state && (
              <path
                d="M 78 0 C 72 -3.6 64 -5 56 -5 L -52 -5 L -72 -7.5 L -78 -2 L -78 2 L -72 7.5 L -52 5 L 56 5 C 64 5 72 3.6 78 0 Z"
                fill="none"
                stroke={C.cyan}
                strokeWidth={1.1}
                strokeDasharray="4 2.4"
                opacity={0.95}
                pointerEvents="none"
              />
            )}
            <circle cx={-70} cy={2} r={2.4} fill="#2a4a5a" pointerEvents="none" />
          </g>
          <text x={194} y={61} textAnchor="end" fontSize={6} fill={C.textDim} fontFamily={MONO}>
            ALT {state.altitude_m.toFixed(0)} m · PITCH {pitch.toFixed(1)}°
          </text>
        </svg>
      </g>

      {showAlt && state.alt_track_hull_state && (
        <g opacity={0.9}>
          <circle cx={planeX} cy={planeY} r={u * 10} fill="none" stroke={C.cyan} strokeWidth={u * 1.3} strokeDasharray={`${u * 4} ${u * 3}`} />
          <text x={viewW - u * 10} y={top + u * 28} textAnchor="end" fontSize={u * 11.5} fill={C.cyan} fontFamily={MONO}>
            COMPETING · {state.alt_track_hull_state.toUpperCase()} · {truncateText(state.alt_track_label ?? '', 34)}
          </text>
        </g>
      )}

      <text x={viewW - u * 10} y={top + u * 14} textAnchor="end" fontSize={u * 12} fill={C.textDim} fontFamily={MONO}>
        ALT {state.altitude_m.toFixed(0)} m · PITCH {pitch.toFixed(1)}° · {pitch > 2 ? 'FLARE' : pitch < -2 ? 'GLIDE' : 'LEVEL'}
      </text>
      <AttitudeIndicator x={u * 40} y={top + u * 58} r={u * 27} pitch={pitch} roll={state.roll_deg} />
    </svg>
  );
}

function BridgeSideProfile({
  state,
  profile,
  width,
  height,
  selectedCompartment,
  onCompartment,
  hazardLabel,
  vesselLabel,
}: {
  state: ForensicState;
  profile: StructureProfile;
  width: number;
  height: number;
  selectedCompartment: string | null;
  onCompartment: (id: string) => void;
  hazardLabel: string;
  vesselLabel: string;
}) {
  const L = profile.length_m;
  const H = Math.max(10, profile.height_m);
  const aspect = width / Math.max(1, height);
  const viewW = L * 1.55;
  const viewH = viewW / aspect;
  const minX = -L * 0.16;
  const top = -viewH * 0.62;
  const u = viewH / Math.max(1, height);
  const waterLine = 0;
  const pierX = L * 0.78;
  const spanY = -H * 0.95;
  const collapsed = state.bridge_span_collapsed;
  const pulse = 0.5 + 0.5 * Math.sin(state.t * 2.2);
  const lightsOn = state.lights_on;
  const anchorDropped = /anchor|ground|chain|allision|contact|collision/i.test(state.label) || collapsed;
  const distToHazard = Math.hypot((state.hazard_x_m ?? 0) - state.close_x_m, (state.hazard_y_m ?? 0) - state.close_y_m);
  const approachOffset = collapsed ? 0 : Math.min(L * 0.58, distToHazard * 0.55);
  const shipBowX = pierX - H * 0.02;
  const deckH = H * 0.42;
  const draft = H * 0.22;
  const keyDown = (event: ReactKeyboardEvent, id: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onCompartment(id);
    }
  };

  return (
    <svg
      className="forensic-stage-svg"
      data-testid="forensic-stage-b-svg"
      width="100%"
      height="100%"
      viewBox={`${minX} ${top} ${viewW} ${viewH}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Side elevation of the bridge allision"
    >
      <defs>
        <linearGradient id="b-waterGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#17607a" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#04151e" stopOpacity={0.2} />
        </linearGradient>
        <linearGradient id="b-shipHullBridge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b3b44" />
          <stop offset="100%" stopColor="#0e181d" />
        </linearGradient>
        <radialGradient id="b-impactGlowSide">
          <stop offset="0%" stopColor="#ffd2a1" stopOpacity={0.85} />
          <stop offset="35%" stopColor="#ff9f45" stopOpacity={0.4} />
          <stop offset="100%" stopColor="#ff7a2e" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={minX} y={top} width={viewW} height={viewH} fill="#030a0d" />
      <WaterSurface minX={minX} width={viewW} bottom={viewH + top} u={u} phase={state.t} prefix="b" />

      <g>
        <rect x={pierX - H * 0.12} y={waterLine - H * 0.2} width={H * 0.24} height={H * 1.2} fill="#4a3f31" stroke="#8a7354" strokeWidth={u} />
        <rect x={pierX - H * 0.2} y={spanY - H * 0.12} width={H * 0.4} height={H * 0.3} fill="#6d5b42" stroke="#a89070" strokeWidth={u * 0.8} />
        <text x={pierX} y={waterLine + H * 0.55} textAnchor="middle" fontSize={u * 11.5} fill="#c9a45f" fontFamily={MONO}>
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
                <rect x={pierX + side * H * 0.2 - (side > 0 ? 0 : H * 0.9)} y={spanY - H * 0.06} width={H * 0.9} height={H * 0.12} fill="#7d5f30" opacity={0.75} />
                <line x1={pierX + side * H * 0.2} y1={spanY - H * 0.06} x2={pierX + side * H * 1.1} y2={spanY - H * 0.06} stroke="#c9a45f" strokeWidth={u * 1.2} />
                <line x1={pierX + side * H * 0.2} y1={spanY + H * 0.06} x2={pierX + side * H * 1.1} y2={spanY + H * 0.06} stroke="#c9a45f" strokeWidth={u * 1.2} />
              </g>
            ))}
            {Array.from({ length: 7 }, (_, index) => (
              <rect key={index} x={pierX - H * 0.5 + index * H * 0.18} y={waterLine - H * 0.04 - (index % 3) * H * 0.05} width={H * 0.12} height={H * 0.05} fill="#6b5026" opacity={0.8} transform={`rotate(${index * 13} ${pierX} ${waterLine})`} />
            ))}
            <circle cx={pierX} cy={spanY} r={H * (0.5 + pulse * 0.15)} fill="url(#b-impactGlowSide)" opacity={0.85} />
          </g>
        )}
      </g>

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
          fill="url(#b-shipHullBridge)"
          stroke="#5c727e"
          strokeWidth={u * 1.2}
        />
        <rect x={minX - L * 0.05} y={-deckH - H * 0.2} width={L * 0.4} height={H * 0.2} fill="#9fb0b9" fillOpacity={lightsOn ? 0.9 : 0.45} stroke="#d7e3e8" strokeOpacity={0.3} strokeWidth={u * 0.6} />
        {Array.from({ length: 10 }, (_, index) => (
          <rect key={index} x={minX + L * 0.02 + index * L * 0.035} y={-deckH - H * 0.16} width={L * 0.026} height={H * 0.11} fill={['#b05c3b', '#3f7f86', '#8f7a3d', '#5d6f8a'][index % 4]} opacity={lightsOn ? 0.8 : 0.45} />
        ))}
        {Array.from({ length: 9 }, (_, index) => (
          <circle key={index} cx={minX + L * 0.08 + index * L * 0.045} cy={-deckH * 0.4} r={u * 1.6} fill={lightsOn ? '#ffd27a' : '#142029'} opacity={lightsOn ? 0.95 : 0.8} />
        ))}
        {anchorDropped && (
          <g stroke={C.amber} strokeWidth={u * 1.3} opacity={0.9}>
            <line x1={shipBowX - L * 0.07} y1={-deckH * 0.2} x2={shipBowX - L * 0.1} y2={waterLine + H * 0.75} strokeDasharray={`${u * 3} ${u * 2}`} />
            <circle cx={shipBowX - L * 0.1} cy={waterLine + H * 0.75} r={u * 2.4} fill={C.amber} />
          </g>
        )}
        {!lightsOn && (
          <g transform={`translate(${shipBowX - L * 0.28} ${-deckH - H * 0.44})`}>
            <rect x={-u * 56} y={-u * 10} width={u * 112} height={u * 17} rx={u * 3} fill="#1b0e0c" stroke={C.red} strokeWidth={u} opacity={0.95} />
            <text textAnchor="middle" y={u * 2.2} fontSize={u * 9.5} fontWeight={700} fill={C.red} fontFamily={MONO}>
              BLACKOUT · NO POWER
            </text>
          </g>
        )}
        <text x={shipBowX - L * 0.28} y={draft * 0.65} textAnchor="middle" fontSize={u * 10} fill={C.textDim} fontFamily={MONO}>
          {vesselLabel.toUpperCase()}
        </text>
        {collapsed && <circle cx={shipBowX} cy={-H * 0.25} r={H * (0.32 + pulse * 0.1)} fill="url(#b-impactGlowSide)" opacity={0.9} />}
      </g>

      {/* compartment cutaway inset for the vessel hull */}
      <g>
        <svg x={minX + u * 10} y={top + u * 34} width={viewW * 0.34} height={viewH * 0.2} viewBox="0 0 220 48" preserveAspectRatio="xMidYMid meet">
          <rect x={0} y={0} width={220} height={48} fill="rgba(4,10,14,0.82)" stroke={C.border} strokeWidth={0.6} />
          <text x={5} y={8} fontSize={6.2} fill={C.textFaint} fontFamily={MONO} letterSpacing="0.04em">
            {vesselLabel} HULL · COMPARTMENTS
          </text>
          <path d="M 8 26 L 14 20 L 200 20 Q 212 20 212 26 L 212 32 Q 212 38 200 38 L 14 38 Z" fill="#101c22" stroke="#415a66" strokeWidth={0.7} />
          {profile.compartments.map((compartment) => {
            const x = 8 + compartment.x_start_frac * 204;
            const w = (compartment.x_end_frac - compartment.x_start_frac) * 204;
            const fill = state.compartment_fill[compartment.id] ?? 0;
            const selected = selectedCompartment === compartment.id;
            const waterTop = 38 - fill * 18;
            return (
              <g key={compartment.id} className="compartment-node" role="button" tabIndex={0} onClick={() => onCompartment(compartment.id)} onKeyDown={(event) => keyDown(event, compartment.id)}>
                {fill > 0.01 && <rect x={x} y={waterTop} width={Math.max(0, w - 0.5)} height={38 - waterTop} fill="#3da9cf" opacity={0.72} />}
                <rect x={x} y={20} width={Math.max(0, w - 0.5)} height={18} fill={selected ? C.cyan : 'transparent'} fillOpacity={selected ? 0.14 : 0} stroke={C.cyan} strokeOpacity={selected ? 1 : 0.22} strokeWidth={0.35} />
                {w > 26 && (
                  <text x={x + w / 2} y={17} textAnchor="middle" fontSize={6} fill={C.cyan} fillOpacity={0.75} fontFamily={MONO}>
                    {compartment.id}
                  </text>
                )}
                <title>
                  {compartment.name} · {compartment.label} · fill {formatPercent(fill, 0)}
                </title>
              </g>
            );
          })}
        </svg>
      </g>

      <text x={minX + u * 10} y={top + u * 14} fontSize={u * 12} fill={lightsOn ? C.textDim : C.red} fontFamily={MONO}>
        {lightsOn ? 'POWER ON' : 'BLACKOUT · POWER OFF'} · {collapsed ? 'SPAN COLLAPSED' : `DIST ${distToHazard.toFixed(0)} m`}
      </text>
      <AttitudeIndicator x={minX + viewW - u * 40} y={top + u * 58} r={u * 27} pitch={state.pitch_deg} roll={state.roll_deg} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Telemetry bar                                                       */
/* ------------------------------------------------------------------ */

function TelemetryBar({ state, profile }: { state: ForensicState; profile: StructureProfile }) {
  const funnels = state.funnels_standing ?? profile.funnel_or_engine_count;
  const hullColor =
    state.hull_state === 'intact'
      ? C.green
      : state.hull_state === 'splitting'
        ? C.amber
        : state.hull_state === 'ditched'
          ? C.cyan
          : C.red;
  const floodedNames = state.flooded_compartments
    .map((id) => profile.compartments.find((compartment) => compartment.id === id)?.name ?? id)
    .slice(0, 4);

  return (
    <div className="forensic-telemetry" data-testid="forensic-telemetry">
      <TelemetryItem label="PITCH" value={`${state.pitch_deg.toFixed(1)}°`} tone={Math.abs(state.pitch_deg) > 5 ? 'amber' : 'default'} />
      <TelemetryItem label="ROLL" value={`${state.roll_deg.toFixed(1)}°`} tone={Math.abs(state.roll_deg) > 5 ? 'amber' : 'default'} />
      <TelemetryItem label="HULL STATE" value={state.hull_state.toUpperCase()} tone={state.hull_state === 'intact' ? 'green' : state.hull_state === 'splitting' ? 'amber' : 'red'} />
      <TelemetryItem label="LIGHTS" value={state.lights_on ? 'ON' : 'OUT'} tone={state.lights_on ? 'amber' : 'dim'} />
      <TelemetryItem label="FLOOD" value={formatPercent(state.flood_level_frac, 0)} tone="cyan" />
      <TelemetryItem label={profile.kind === 'ship' ? 'FUNNELS' : 'ENGINES'} value={`${Math.round(funnels)}/${profile.funnel_or_engine_count}`} tone={funnels < profile.funnel_or_engine_count ? 'orange' : 'default'} />
      <TelemetryItem label="LIFEBOATS" value={`${Math.floor(state.lifeboats_launched)} LAUNCHED`} tone={state.lifeboats_launched > 0 ? 'green' : 'dim'} />
      {profile.kind === 'aircraft' && <TelemetryItem label="ALTITUDE" value={`${state.altitude_m.toFixed(0)} m`} tone="cyan" />}
      <div className="telemetry-item telemetry-wide">
        <span className="telemetry-label">FLOODED COMPARTMENTS · {state.flooded_compartments.length}</span>
        <span className="telemetry-value" title={floodedNames.join(' · ')}>
          {state.flooded_compartments.length === 0
            ? 'HULL WATERTIGHT · NONE FLOODED'
            : `${floodedNames.join(' · ')}${state.flooded_compartments.length > floodedNames.length ? ` +${state.flooded_compartments.length - floodedNames.length}` : ''}`}
        </span>
      </div>
      <div className="telemetry-item">
        <span className="telemetry-label">HULL</span>
        <span className="telemetry-value" style={{ color: hullColor }}>
          {state.hull_state.toUpperCase()}
        </span>
      </div>
      <div className="telemetry-item">
        <span className="telemetry-label">STEP</span>
        <span className="telemetry-value">
          {state.index + 1} · {state.clockLabel}
        </span>
      </div>
    </div>
  );
}

function TelemetryItem({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'amber' | 'green' | 'red' | 'cyan' | 'orange' | 'dim';
}) {
  return (
    <div className="telemetry-item">
      <span className="telemetry-label">{label}</span>
      <span className={`telemetry-value tone-${tone}`}>{value}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function truncateText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

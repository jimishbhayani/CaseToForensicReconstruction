import { useMemo } from 'react';
import { COLORS, ENTITY_COLORS, FONT_MONO, FONT_SANS, eventColor, landmarkColor, trackColor } from '../theme';
import type { Entity, Landmark, MapBounds, NarrativeTrack, SceneGraph, Sightline, TimelineEvent } from '../lib/types';
import { poseAt, type Pose, type PosePoint } from '../lib/interpolate';
import { arrowHeadPoints, clamp, niceStep, polylinePath, smoothstep, stepsBetween } from '../lib/map';
import { entityPosePoints, timedEvents, trackPosePoints } from '../lib/timeline';
import { formatCoordinate, formatDuration, formatGridLabel, formatMeters } from '../lib/format';
import { Panel } from './ui';

interface View {
  minX: number;
  minY: number;
  w: number;
  h: number;
}

interface LabelRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const rectsOverlap = (a: LabelRect, b: LabelRect, padding = 0): boolean =>
  a.x1 < b.x2 + padding && a.x2 > b.x1 - padding && a.y1 < b.y2 + padding && a.y2 > b.y1 - padding;

const rectInsideView = (rect: LabelRect, view: View): boolean =>
  rect.x1 >= view.minX &&
  rect.x2 <= view.minX + view.w &&
  rect.y1 >= -(view.minY + view.h) &&
  rect.y2 <= -view.minY;

/** Approximate the box of an entity name drawn beside its marker. */
function entityLabelRect(name: string, x: number, y: number, fontSize: number, anchor: 'start' | 'end' = 'start'): LabelRect {
  const width = name.length * fontSize * 0.56;
  const offset = 11 * (fontSize / 13);
  const x1 = anchor === 'end' ? x - offset - width : x + offset;
  return {
    x1,
    x2: x1 + width,
    y1: y - 10 * (fontSize / 13) - fontSize * 0.8,
    y2: y - 10 * (fontSize / 13) + fontSize * 0.2,
  };
}

/** Short, concise name used in compact mini-maps. */
function compactEntityName(name: string): string {
  const base = name.split(' (')[0].trim();
  return base.length > 26 ? `${base.slice(0, 25)}…` : base;
}

/** Approximate the box of a centred monospace event caption. */
function eventLabelRect(text: string, x: number, y: number, fontSize: number): LabelRect {
  const width = text.length * fontSize * 0.6;
  return {
    x1: x - width / 2,
    x2: x + width / 2,
    y1: y - 12 * (fontSize / 11.5) - fontSize * 0.8,
    y2: y - 12 * (fontSize / 11.5) + fontSize * 0.2,
  };
}

interface MapPanelProps {
  scene: SceneGraph;
  simTime: number;
  frame: number;
  width: number;
  height: number;
  focus: { x: number; y: number } | null;
  contradictionEventIds: Set<string>;
  /** Keep the full regional view instead of zooming to the focus point. */
  macroView?: boolean;
  /** Hide secondary HUD chrome for small embedded maps. */
  compact?: boolean;
}

const clampCenter = (value: number, min: number, max: number, size: number): number => {
  if (size >= max - min) return (min + max) / 2;
  return clamp(value, min + size / 2, max - size / 2);
};

export const MapPanel: React.FC<MapPanelProps> = ({
  scene,
  simTime,
  frame,
  width,
  height,
  focus,
  contradictionEventIds,
  macroView = false,
  compact = false,
}) => {
  const bounds = scene.map_bounds;
  const boundsW = bounds.max_x - bounds.min_x;
  const boundsH = bounds.max_y - bounds.min_y;
  const innerW = width - 2;
  const headerH = compact ? 38 : 52;
  const innerH = height - headerH;

  const aspect = innerW / Math.max(1, innerH);
  const fullW = Math.max(boundsW, boundsH * aspect);
  const fullH = fullW / aspect;
  const followW = Math.min(fullW, Math.max(boundsW * 0.44, 5000));
  const followH = Math.min(fullH, followW / aspect);

  const intro = macroView ? 0 : smoothstep(0, 58, frame);
  const viewW = fullW + (followW - fullW) * intro;
  const viewH = fullH + (followH - fullH) * intro;

  const centerX = (bounds.min_x + bounds.max_x) / 2;
  const centerY = (bounds.min_y + bounds.max_y) / 2;
  const targetX = focus ? clampCenter(focus.x, bounds.min_x, bounds.max_x, followW) : centerX;
  const targetY = focus ? clampCenter(focus.y, bounds.min_y, bounds.max_y, followH) : centerY;
  const cx = centerX + (targetX - centerX) * intro;
  const cy = centerY + (targetY - centerY) * intro;

  const view: View = { minX: cx - viewW / 2, minY: cy - viewH / 2, w: viewW, h: viewH };
  const u = view.w / 1000;

  const events = useMemo(() => timedEvents(scene), [scene]);
  const entityPoints = useMemo(() => entityPosePoints(scene), [scene]);
  const trackPoints = useMemo(
    () => scene.narrative_tracks.map((track) => ({ track, points: trackPosePoints(track) })),
    [scene],
  );
  const active = events.filter((item) => item.t <= simTime + 1e-6).at(-1) ?? events[0] ?? null;
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.32);

  const focusEntity = scene.entities.find((entity) => entity.id === active?.event.entity_id) ?? scene.entities[0];
  const focusPose = focusEntity
    ? entityPose(focusEntity, entityPoints.get(focusEntity.id), simTime)
    : null;

  const labelPlacements = useMemo(() => placeLandmarkLabels(scene.landmarks, u, view), [scene.landmarks, u, view]);

  // In compact mode only the primary vessel/aircraft label and (when it does
  // not collide with it) the active event label are drawn, so the mini-map
  // never stacks text over text around the encounter point.
  const primaryEntity =
    scene.entities.find((entity) => entity.kind === 'vessel' || entity.kind === 'aircraft') ??
    focusEntity ??
    scene.entities[0];
  const primaryPose = primaryEntity
    ? entityPose(primaryEntity, entityPoints.get(primaryEntity.id), simTime)
    : null;
  const primaryLabelText = primaryEntity ? (compact ? compactEntityName(primaryEntity.name) : primaryEntity.name) : '';
  const primaryLabelAnchor: 'start' | 'end' =
    compact && primaryPose && primaryPose.x > view.minX + view.w * 0.58 ? 'end' : 'start';
  const primaryLabelRect =
    compact && primaryEntity && primaryPose
      ? entityLabelRect(primaryLabelText, primaryPose.x, -primaryPose.y, 13 * u, primaryLabelAnchor)
      : null;
  const activeEventLabel = active ? `${formatDuration(active.t)} · ${active.event.kind.replaceAll('_', ' ').toUpperCase()}` : null;
  const activeEventRect =
    compact && active && activeEventLabel
      ? eventLabelRect(activeEventLabel, active.event.x, -active.event.y, 11.5 * u)
      : null;
  const showActiveEventLabel =
    !compact ||
    (activeEventRect != null &&
      rectInsideView(activeEventRect, view) &&
      (primaryLabelRect == null || !rectsOverlap(primaryLabelRect, activeEventRect, 3 * u)));

  return (
    <Panel style={{ width, height, display: 'flex', flexDirection: 'column' }}>
      <div
        style={{
          height: headerH,
          flex: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: compact ? '0 10px' : '0 16px',
          borderBottom: `1px solid ${COLORS.border}`,
          backgroundColor: 'rgba(7,16,21,0.6)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 8 : 12, minWidth: 0 }}>
          <span
            style={{
              width: 7,
              height: 7,
              flex: 'none',
              borderRadius: '50%',
              backgroundColor: COLORS.red,
              boxShadow: `0 0 ${8 + pulse * 8}px ${COLORS.red}`,
              opacity: 0.6 + pulse * 0.4,
            }}
          />
          <span style={{ fontFamily: FONT_MONO, fontSize: compact ? 11 : 13, letterSpacing: compact ? 1.6 : 2.4, color: COLORS.textDim, whiteSpace: 'nowrap' }}>
            {compact ? 'REGIONAL RADAR · MACRO' : 'TACTICAL RECONSTRUCTION'}
          </span>
          {!compact && (
            <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1.2, color: COLORS.textFaint, whiteSpace: 'nowrap' }}>
              {scene.case_meta.case_id} · {scene.map_bounds.units.toUpperCase()}
            </span>
          )}
        </div>
        {!compact && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1.2, color: COLORS.textFaint }}>
              ORIGIN: {scene.map_bounds.origin_description.slice(0, 64)}
              {scene.map_bounds.origin_description.length > 64 ? '…' : ''}
            </span>
          </div>
        )}
        {compact && (
          <span style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1, color: COLORS.textFaint, whiteSpace: 'nowrap' }}>
            {scene.case_meta.case_id.toUpperCase()}
          </span>
        )}
      </div>

      <div style={{ position: 'relative', flex: 1, overflow: 'hidden' }}>
        <svg
          width="100%"
          height="100%"
          viewBox={`${view.minX} ${-(view.minY + view.h)} ${view.w} ${view.h}`}
          preserveAspectRatio="xMidYMid meet"
          style={{ display: 'block' }}
        >
          <rect
            x={view.minX}
            y={-(view.minY + view.h)}
            width={view.w}
            height={view.h}
            fill={COLORS.bgDeep}
          />
          <rect
            x={bounds.min_x}
            y={-bounds.max_y}
            width={boundsW}
            height={boundsH}
            fill={COLORS.panel}
          />
          <GridLayer bounds={bounds} view={view} u={u} />

          <g>
            {scene.landmarks.map((landmark, index) => (
              <LandmarkNode
                key={landmark.id}
                landmark={landmark}
                u={u}
                placement={compact ? null : labelPlacements[index]}
              />
            ))}
          </g>

          <g>
            {events.flatMap(({ event, t }) =>
              event.sightlines.map((sightline, index) => (
                <SightlineRay
                  key={`${event.id}-sl-${index}`}
                  sightline={sightline}
                  event={event}
                  eventTime={t}
                  time={simTime}
                  scene={scene}
                  entityPoints={entityPoints}
                  u={u}
                />
              )),
            )}
          </g>

          <g>
            {trackPoints.map(({ track, points }) => (
              <TrackLine key={track.id} track={track} points={points} time={simTime} u={u} />
            ))}
          </g>

          <g>
            {scene.entities.map((entity, index) => (
              <EntityNode
                key={entity.id}
                entity={entity}
                points={entityPoints.get(entity.id)}
                time={simTime}
                u={u}
                color={entity.color ?? ENTITY_COLORS[index % ENTITY_COLORS.length]}
                showLabel={!compact || entity.id === primaryEntity?.id}
                labelText={entity.id === primaryEntity?.id ? primaryLabelText : undefined}
                labelAnchor={entity.id === primaryEntity?.id ? primaryLabelAnchor : 'start'}
              />
            ))}
          </g>

          <g>
            {events.map(({ event, t, index }) => (
              <EventNode
                key={event.id}
                event={event}
                t={t}
                u={u}
                active={active?.event.id === event.id}
                contradiction={contradictionEventIds.has(event.id)}
                pulse={pulse}
                index={index}
                showLabel={active?.event.id !== event.id || showActiveEventLabel}
                showIndex={!compact}
              />
            ))}
          </g>

          <ScaleBar view={view} u={u} />
        </svg>

        <Compass northAxisDeg={bounds.north_axis_deg ?? 0} size={compact ? 64 : 96} />

        {!compact && (
          <div
            style={{
              position: 'absolute',
              left: 14,
              bottom: 12,
              display: 'flex',
              gap: 18,
              alignItems: 'baseline',
              padding: '7px 11px',
              border: `1px solid ${COLORS.border}`,
              backgroundColor: 'rgba(4,10,14,0.82)',
              fontFamily: FONT_MONO,
              fontSize: 12,
              letterSpacing: 1,
              color: COLORS.textDim,
            }}
          >
            <span style={{ color: COLORS.cyan }}>
              {focusPose ? formatCoordinate(focusPose.x, focusPose.y) : 'E 0 m · N 0 m'}
            </span>
            <span>HDG {focusPose ? `${Math.round(focusPose.heading)}°` : '—'}</span>
            <span>ALT {focusPose?.z != null ? `${Math.round(focusPose.z)} m` : '—'}</span>
            <span>SPD {focusPose?.speed != null ? `${Math.round(focusPose.speed)} m/s` : '—'}</span>
          </div>
        )}

        <div
          style={{
            position: 'absolute',
            left: 14,
            top: 12,
            display: compact ? 'none' : 'flex',
            gap: 8,
            flexWrap: 'wrap',
            maxWidth: innerW - 160,
          }}
        >
          {scene.entities.slice(0, 5).map((entity, index) => (
            <span
              key={entity.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontFamily: FONT_MONO,
                fontSize: 11,
                letterSpacing: 1,
                color: COLORS.textDim,
                padding: '4px 8px',
                backgroundColor: 'rgba(4,10,14,0.72)',
                border: `1px solid ${COLORS.border}`,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  backgroundColor: entity.color ?? ENTITY_COLORS[index % ENTITY_COLORS.length],
                }}
              />
              {entity.name}
            </span>
          ))}
        </div>
      </div>
    </Panel>
  );
};

/* ------------------------------------------------------------------ */
/* Grid                                                                */
/* ------------------------------------------------------------------ */

function GridLayer({ bounds, view, u }: { bounds: MapBounds; view: View; u: number }) {
  const majorStep = niceStep(view.w / 12);
  const minorStep = majorStep / 5;
  const xMin = Math.max(bounds.min_x, view.minX);
  const xMax = Math.min(bounds.max_x, view.minX + view.w);
  const yMin = Math.max(bounds.min_y, view.minY);
  const yMax = Math.min(bounds.max_y, view.minY + view.h);

  const verticalMajor = stepsBetween(xMin, xMax, majorStep);
  const horizontalMajor = stepsBetween(yMin, yMax, majorStep);
  const verticalMinor = stepsBetween(xMin, xMax, minorStep);
  const horizontalMinor = stepsBetween(yMin, yMax, minorStep);

  const isMajor = (value: number) => Math.abs(value / majorStep - Math.round(value / majorStep)) < 1e-6;
  const left = bounds.min_x;
  const right = bounds.max_x;
  const top = -bounds.max_y;
  const bottom = -bounds.min_y;
  const labelY = -view.minY - 6 * u;
  const labelX = view.minX + 6 * u;

  return (
    <g>
      {verticalMinor.filter((x) => !isMajor(x)).map((x) => (
        <line key={`vx-${x}`} x1={x} y1={top} x2={x} y2={bottom} stroke={COLORS.gridMinor} strokeWidth={0.7 * u} />
      ))}
      {horizontalMinor.filter((y) => !isMajor(y)).map((y) => (
        <line key={`hy-${y}`} x1={left} y1={-y} x2={right} y2={-y} stroke={COLORS.gridMinor} strokeWidth={0.7 * u} />
      ))}
      {verticalMajor.map((x) => (
        <line key={`vm-${x}`} x1={x} y1={top} x2={x} y2={bottom} stroke={COLORS.gridMajor} strokeWidth={0.9 * u} />
      ))}
      {horizontalMajor.map((y) => (
        <line key={`hm-${y}`} x1={left} y1={-y} x2={right} y2={-y} stroke={COLORS.gridMajor} strokeWidth={0.9 * u} />
      ))}

      {verticalMajor.map((x) => (
        <text
          key={`vl-${x}`}
          x={x}
          y={labelY}
          textAnchor="middle"
          fontSize={9 * u}
          fill={COLORS.textFaint}
          fontFamily={FONT_MONO}
        >
          {formatGridLabel(x)}
        </text>
      ))}
      {horizontalMajor.map((y) => (
        <text
          key={`hl-${y}`}
          x={labelX}
          y={-y + 3 * u}
          textAnchor="start"
          fontSize={9 * u}
          fill={COLORS.textFaint}
          fontFamily={FONT_MONO}
        >
          {formatGridLabel(y)}
        </text>
      ))}

      {bounds.min_x <= 0 && bounds.max_x >= 0 && (
        <line x1={0} y1={top} x2={0} y2={bottom} stroke={COLORS.borderBright} strokeWidth={1.1 * u} opacity={0.55} />
      )}
      {bounds.min_y <= 0 && bounds.max_y >= 0 && (
        <line x1={left} y1={0} x2={right} y2={0} stroke={COLORS.borderBright} strokeWidth={1.1 * u} opacity={0.55} />
      )}

      <rect
        x={bounds.min_x}
        y={-bounds.max_y}
        width={bounds.max_x - bounds.min_x}
        height={bounds.max_y - bounds.min_y}
        fill="none"
        stroke={COLORS.borderBright}
        strokeWidth={1.3 * u}
        opacity={0.8}
      />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Landmarks                                                           */
/* ------------------------------------------------------------------ */

interface LabelPlacement {
  dx: number;
  dy: number;
  anchor: 'start' | 'middle' | 'end';
  fontSize: number;
}

function placeLandmarkLabels(landmarks: Landmark[], u: number, view: View): Array<LabelPlacement | null> {
  const fontSize = 12.5 * u;
  const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const overlap = (a: { x1: number; y1: number; x2: number; y2: number }, b: typeof a) =>
    a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
  const margin = 4 * u;
  const inside = (rect: { x1: number; y1: number; x2: number; y2: number }) =>
    rect.x1 >= view.minX + margin &&
    rect.x2 <= view.minX + view.w - margin &&
    rect.y1 >= -(view.minY + view.h) + margin &&
    rect.y2 <= -view.minY - margin;

  return landmarks.map((landmark) => {
    const textWidth = landmark.name.length * fontSize * 0.56;
    const boxH = fontSize * 1.15;
    const candidates: LabelPlacement[] = [
      { dx: 9 * u, dy: -9 * u, anchor: 'start', fontSize },
      { dx: 9 * u, dy: 17 * u, anchor: 'start', fontSize },
      { dx: -9 * u, dy: -9 * u, anchor: 'end', fontSize },
      { dx: -9 * u, dy: 17 * u, anchor: 'end', fontSize },
      { dx: 0, dy: -14 * u, anchor: 'middle', fontSize },
      { dx: 0, dy: 23 * u, anchor: 'middle', fontSize },
    ];
    for (const candidate of candidates) {
      const left =
        candidate.anchor === 'start'
          ? landmark.x + candidate.dx
          : candidate.anchor === 'end'
            ? landmark.x + candidate.dx - textWidth
            : landmark.x - textWidth / 2;
      const top = -landmark.y + candidate.dy - boxH;
      const rect = { x1: left, y1: top, x2: left + textWidth, y2: top + boxH };
      if (!inside(rect)) continue;
      if (!placed.some((item) => overlap(item, rect))) {
        placed.push(rect);
        return candidate;
      }
    }
    return null;
  });
}

function LandmarkNode({
  landmark,
  u,
  placement,
}: {
  landmark: Landmark;
  u: number;
  placement: LabelPlacement | null;
}) {
  const color = landmarkColor(landmark.kind);
  const x = landmark.x;
  const y = -landmark.y;
  return (
    <g>
      {landmark.uncertainty_m != null && landmark.uncertainty_m > 0 && (
        <circle
          cx={x}
          cy={y}
          r={landmark.uncertainty_m}
          fill={color}
          fillOpacity={0.022}
          stroke={color}
          strokeOpacity={0.14}
          strokeWidth={0.8 * u}
          strokeDasharray={`${4 * u} ${7 * u}`}
        />
      )}
      <g
        transform={`translate(${x} ${y}) scale(${u})`}
        stroke={color}
        strokeWidth={1.4}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <LandmarkGlyph kind={landmark.kind} color={color} />
      </g>
      {placement && (
        <text
          x={x + placement.dx}
          y={y + placement.dy}
          textAnchor={placement.anchor}
          fontSize={placement.fontSize}
          fill={color}
          opacity={0.95}
          fontFamily={FONT_SANS}
          paintOrder="stroke"
          stroke={COLORS.bg}
          strokeWidth={3.4 * u}
        >
          {landmark.name}
        </text>
      )}
    </g>
  );
}

function LandmarkGlyph({ kind, color }: { kind: string; color: string }) {
  switch (kind) {
    case 'airport':
      return (
        <>
          <circle r={4.5} />
          <path d="M-6 0 H6 M0 -6 V6" />
        </>
      );
    case 'runway':
      return (
        <>
          <rect x={-6.5} y={-1.6} width={13} height={3.2} fill={color} fillOpacity={0.18} />
          <path d="M-4.5 0 H4.5" strokeDasharray="1.6 1.2" />
        </>
      );
    case 'channel':
    case 'shoreline':
      return <path d="M-7 1 Q-4 -3 0 0 T7 -1" />;
    case 'pier':
      return (
        <>
          <rect x={-2} y={-6} width={4} height={12} fill={color} fillOpacity={0.18} />
          <path d="M0 -6 V6" />
        </>
      );
    case 'tower':
      return (
        <>
          <path d="M0 -7 L4 4 H-4 Z" fill={color} fillOpacity={0.12} />
          <circle cy={-7} r={1.4} fill={color} />
        </>
      );
    case 'building':
      return <rect x={-4} y={-4} width={8} height={8} fill={color} fillOpacity={0.15} />;
    case 'buoy':
      return (
        <>
          <circle r={2.2} fill={color} fillOpacity={0.3} />
          <circle r={5} strokeDasharray="1.5 2" />
        </>
      );
    case 'road':
      return <path d="M-7 0 H7" strokeDasharray="3 2" />;
    default:
      return (
        <>
          <path d="M0 -5 L5 0 L0 5 L-5 0 Z" fill={color} fillOpacity={0.12} />
          <circle r={1.1} fill={color} />
        </>
      );
  }
}

/* ------------------------------------------------------------------ */
/* Entities                                                            */
/* ------------------------------------------------------------------ */

function entityPose(entity: Entity, points: PosePoint[] | undefined, time: number): Pose | null {
  if (points?.length) return poseAt(points, time);
  if (entity.initial_x != null && entity.initial_y != null) {
    return { x: entity.initial_x, y: entity.initial_y, heading: 0, z: null, tilt: null, speed: null };
  }
  return null;
}

function EntityNode({
  entity,
  points,
  time,
  u,
  color,
  showLabel = true,
  labelText,
  labelAnchor = 'start',
}: {
  entity: Entity;
  points: PosePoint[] | undefined;
  time: number;
  u: number;
  color: string;
  showLabel?: boolean;
  labelText?: string;
  labelAnchor?: 'start' | 'end';
}) {
  const pose = entityPose(entity, points, time);
  if (!pose) return null;

  const trail = (points ?? []).filter((point) => point.t <= time).map((point) => ({ x: point.x, y: -point.y }));
  trail.push({ x: pose.x, y: -pose.y });

  const labelSize = 13 * u;

  return (
    <g>
      {trail.length > 1 && (
        <path
          d={polylinePath(trail)}
          fill="none"
          stroke={color}
          strokeWidth={1.2 * u}
          strokeDasharray={`${2.5 * u} ${3.5 * u}`}
          opacity={0.45}
        />
      )}
      <g transform={`translate(${pose.x} ${-pose.y})`}>
        <HeadingArrow heading={pose.heading} u={u} color={color} length={16} />
        <g transform={`rotate(${pose.heading}) scale(${u * 1.15})`}>
          <EntityGlyph kind={entity.kind} color={color} />
        </g>
      </g>
      {showLabel && (
        <text
          x={labelAnchor === 'end' ? pose.x - 11 * u : pose.x + 11 * u}
          y={-pose.y - 10 * u}
          textAnchor={labelAnchor}
          fontSize={labelSize}
          fill={color}
          opacity={0.95}
          fontFamily={FONT_SANS}
          fontWeight={600}
          paintOrder="stroke"
          stroke={COLORS.bg}
          strokeWidth={3.6 * u}
        >
          {labelText ?? entity.name}
        </text>
      )}
    </g>
  );
}

function EntityGlyph({ kind, color }: { kind: string; color: string }) {
  switch (kind) {
    case 'aircraft':
      return (
        <path
          d="M0 -8 L1.6 -2 L8 2.5 L8 4.5 L1.4 2.6 L1 6 L3.2 8 L3.2 9.5 L0 8.4 L-3.2 9.5 L-3.2 8 L-1 6 L-1.4 2.6 L-8 4.5 L-8 2.5 L-1.6 -2 Z"
          fill={color}
          stroke={COLORS.bgDeep}
          strokeWidth={0.5}
        />
      );
    case 'vessel':
      return (
        <path
          d="M-7 0 L-5 4 L5 4 L7 0 L4 -4 L-4 -4 Z M-2 -4 V-7 H2 V-4"
          fill={color}
          fillOpacity={0.25}
          stroke={color}
          strokeWidth={1.1}
        />
      );
    case 'wildlife':
      return <path d="M-6 0 Q-3 -5 0 0 Q3 -5 6 0" fill="none" stroke={color} strokeWidth={1.3} strokeLinecap="round" />;
    case 'vehicle':
      return <rect x={-5} y={-2.5} width={10} height={5} rx={1} fill={color} fillOpacity={0.5} stroke={color} strokeWidth={1} />;
    case 'person':
      return (
        <>
          <circle cy={-4} r={1.8} fill={color} />
          <path d="M0 -2 V3 M-3 0 H3 M0 3 L-2.5 7 M0 3 L2.5 7" stroke={color} strokeWidth={1.2} />
        </>
      );
    case 'structure':
      return <rect x={-5} y={-5} width={10} height={10} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={1.1} />;
    case 'group':
      return <path d="M0 -6 L5.2 -3 L5.2 3 L0 6 L-5.2 3 L-5.2 -3 Z" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={1.1} />;
    default:
      return (
        <>
          <circle r={4.5} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.2} />
          <circle r={1.4} fill={color} />
        </>
      );
  }
}

/* ------------------------------------------------------------------ */
/* Narrative tracks                                                    */
/* ------------------------------------------------------------------ */

function TrackLine({
  track,
  points,
  time,
  u,
}: {
  track: NarrativeTrack;
  points: PosePoint[];
  time: number;
  u: number;
}) {
  const color = trackColor(track.account_type);
  const full = points.map((point) => ({ x: point.x, y: -point.y }));
  const travelled = points.filter((point) => point.t <= time).map((point) => ({ x: point.x, y: -point.y }));
  const pose = poseAt(points, time);
  if (pose) travelled.push({ x: pose.x, y: -pose.y });

  return (
    <g>
      {full.length > 1 && (
        <path
          d={polylinePath(full)}
          fill="none"
          stroke={color}
          strokeWidth={1.1 * u}
          strokeDasharray={`${3 * u} ${5 * u}`}
          opacity={0.26}
        />
      )}
      {travelled.length > 1 && (
        <path d={polylinePath(travelled)} fill="none" stroke={color} strokeWidth={2 * u} opacity={0.9} />
      )}
      {pose && (
        <g transform={`translate(${pose.x} ${-pose.y})`}>
          <circle r={8 * u} fill={color} opacity={0.1} />
          <rect
            x={-3.2 * u}
            y={-3.2 * u}
            width={6.4 * u}
            height={6.4 * u}
            transform="rotate(45)"
            fill={color}
            stroke={COLORS.bg}
            strokeWidth={1 * u}
          />
          <HeadingArrow heading={pose.heading} u={u} color={color} length={18} />
        </g>
      )}
    </g>
  );
}

function HeadingArrow({
  heading,
  u,
  color,
  length = 16,
}: {
  heading: number;
  u: number;
  color: string;
  length?: number;
}) {
  const radians = (heading * Math.PI) / 180;
  const dx = Math.sin(radians) * length * u;
  const dy = -Math.cos(radians) * length * u;
  const angle = Math.atan2(dy, dx);
  return (
    <g>
      <line x1={0} y1={0} x2={dx} y2={dy} stroke={color} strokeWidth={1.5 * u} opacity={0.9} />
      <polygon points={arrowHeadPoints(dx, dy, angle, 4 * u)} fill={color} opacity={0.9} />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Sightlines                                                          */
/* ------------------------------------------------------------------ */

function entityPosition(
  scene: SceneGraph,
  entityPoints: Map<string, PosePoint[]>,
  entityId: string,
  time: number,
): { x: number; y: number } | null {
  const entity = scene.entities.find((item) => item.id === entityId);
  if (!entity) return null;
  const pose = entityPose(entity, entityPoints.get(entityId), time);
  return pose ? { x: pose.x, y: pose.y } : null;
}

function sightlineEnd(
  sightline: Sightline,
  event: TimelineEvent,
  time: number,
  scene: SceneGraph,
  entityPoints: Map<string, PosePoint[]>,
): { x: number; y: number } | null {
  if (sightline.target_landmark_id) {
    const landmark = scene.landmarks.find((item) => item.id === sightline.target_landmark_id);
    if (landmark) return { x: landmark.x, y: landmark.y };
  }
  if (sightline.target_entity_id) {
    const position = entityPosition(scene, entityPoints, sightline.target_entity_id, time);
    if (position) return position;
  }
  if (sightline.target_x != null && sightline.target_y != null) {
    return { x: sightline.target_x, y: sightline.target_y };
  }
  if (sightline.range_m != null) {
    const radians = (sightline.bearing_deg * Math.PI) / 180;
    const planRange = sightline.range_m * Math.cos(((sightline.elevation_deg ?? 0) * Math.PI) / 180);
    return { x: event.x + Math.sin(radians) * planRange, y: event.y + Math.cos(radians) * planRange };
  }
  return null;
}

function SightlineRay({
  sightline,
  event,
  eventTime,
  time,
  scene,
  entityPoints,
  u,
}: {
  sightline: Sightline;
  event: TimelineEvent;
  eventTime: number;
  time: number;
  scene: SceneGraph;
  entityPoints: Map<string, PosePoint[]>;
  u: number;
}) {
  const end = sightlineEnd(sightline, event, time, scene, entityPoints);
  if (!end) return null;
  const sx = event.x;
  const sy = -event.y;
  const ex = end.x;
  const ey = -end.y;
  const blocked = Boolean(sightline.blocked);
  const color = blocked ? COLORS.red : COLORS.cyan;
  const angle = Math.atan2(ey - sy, ex - sx);
  const opacity = Math.max(0.12, Math.min(1, 0.95 - Math.abs(time - eventTime) / 400));

  return (
    <g opacity={opacity}>
      <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={color} strokeWidth={5 * u} strokeOpacity={0.13} strokeLinecap="round" />
      <line
        x1={sx}
        y1={sy}
        x2={ex}
        y2={ey}
        stroke={color}
        strokeWidth={1.4 * u}
        strokeDasharray={blocked ? `${5 * u} ${4 * u}` : undefined}
        strokeLinecap="round"
      />
      <circle cx={sx} cy={sy} r={2.2 * u} fill={color} />
      {!blocked && <polygon points={arrowHeadPoints(ex, ey, angle, 4.5 * u)} fill={color} />}
      {blocked && (
        <g transform={`translate(${(sx + ex) / 2} ${(sy + ey) / 2})`} stroke={color} strokeWidth={1.6 * u} strokeLinecap="round">
          <line x1={-3.5 * u} y1={-3.5 * u} x2={3.5 * u} y2={3.5 * u} />
          <line x1={-3.5 * u} y1={3.5 * u} x2={3.5 * u} y2={-3.5 * u} />
        </g>
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

function EventNode({
  event,
  t,
  u,
  active,
  contradiction,
  pulse,
  index,
  showLabel = true,
  showIndex = true,
}: {
  event: TimelineEvent;
  t: number;
  u: number;
  active: boolean;
  contradiction: boolean;
  pulse: number;
  index: number;
  showLabel?: boolean;
  showIndex?: boolean;
}) {
  const color = eventColor(event.kind);
  const x = event.x;
  const y = -event.y;

  return (
    <g>
      {contradiction && (
        <circle
          cx={x}
          cy={y}
          r={(9 + pulse * 2) * u}
          fill="none"
          stroke={COLORS.red}
          strokeWidth={1.1 * u}
          strokeDasharray={`${2 * u} ${2 * u}`}
          opacity={0.8}
        />
      )}
      {active && (
        <>
          <circle cx={x} cy={y} r={7 * u} fill="none" stroke={COLORS.white} strokeWidth={1 * u} opacity={0.55} />
          <circle cx={x} cy={y} r={(12 + pulse * 3) * u} fill="none" stroke={color} strokeWidth={0.8 * u} opacity={0.25} />
        </>
      )}
      <circle cx={x} cy={y} r={(active ? 4.5 : 3) * u} fill={color} stroke={COLORS.bgDeep} strokeWidth={1.2 * u} />
      {active && showLabel && (
        <text
          x={x}
          y={y - 12 * u}
          textAnchor="middle"
          fontSize={11.5 * u}
          fill={COLORS.white}
          fontFamily={FONT_MONO}
          paintOrder="stroke"
          stroke={COLORS.bg}
          strokeWidth={3.4 * u}
        >
          {formatDuration(t)} · {event.kind.replaceAll('_', ' ').toUpperCase()}
        </text>
      )}
      <title>
        {event.id} · {event.time} · {event.kind}
        {event.description ? ` · ${event.description}` : ''}
      </title>
      {showIndex && (
        <text x={x} y={y + 14 * u} textAnchor="middle" fontSize={8.5 * u} fill={COLORS.textFaint} fontFamily={FONT_MONO} opacity={0.8}>
          {String(index + 1).padStart(2, '0')}
        </text>
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Overlays                                                            */
/* ------------------------------------------------------------------ */

function ScaleBar({ view, u }: { view: View; u: number }) {
  const length = niceStep(view.w * 0.16);
  const x2 = view.minX + view.w * 0.985;
  const x1 = x2 - length;
  const y = -view.minY - view.h * 0.04;
  return (
    <g>
      <line x1={x1} y1={y} x2={x2} y2={y} stroke={COLORS.textDim} strokeWidth={1.6 * u} />
      <line x1={x1} y1={y - 4 * u} x2={x1} y2={y + 4 * u} stroke={COLORS.textDim} strokeWidth={1.6 * u} />
      <line x1={x2} y1={y - 4 * u} x2={x2} y2={y + 4 * u} stroke={COLORS.textDim} strokeWidth={1.6 * u} />
      <text x={(x1 + x2) / 2} y={y - 7 * u} textAnchor="middle" fontSize={9.5 * u} fill={COLORS.textDim} fontFamily={FONT_MONO}>
        {formatMeters(length)}
      </text>
    </g>
  );
}

function Compass({ northAxisDeg, size = 96 }: { northAxisDeg: number; size?: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        right: 14,
        top: 12,
        width: size,
        height: size,
        opacity: 0.92,
      }}
      title={`North indicator · +y axis is ${northAxisDeg}° from north`}
    >
      <svg viewBox="-32 -32 64 64" width={size} height={size}>
        <circle r={27} fill="rgba(5,10,14,0.82)" stroke={COLORS.border} strokeWidth="1" />
        {Array.from({ length: 12 }, (_, index) => {
          const angle = (index * 30 * Math.PI) / 180;
          const inner = index % 3 === 0 ? 20 : 23;
          return (
            <line
              key={index}
              x1={Math.sin(angle) * inner}
              y1={-Math.cos(angle) * inner}
              x2={Math.sin(angle) * 25}
              y2={-Math.cos(angle) * 25}
              stroke={COLORS.borderBright}
              strokeWidth="1"
            />
          );
        })}
        <g transform={`rotate(${-northAxisDeg})`}>
          <path d="M0 -19 L4.5 4 L0 0.5 L-4.5 4 Z" fill={COLORS.red} />
          <path d="M0 19 L3.5 2 L0 4 L-3.5 2 Z" fill="#4a5f6d" />
          <text y={-21.5} textAnchor="middle" fontSize="7.5" fill={COLORS.text} fontFamily={FONT_MONO}>
            N
          </text>
        </g>
        <circle r={1.8} fill={COLORS.cyan} />
      </svg>
    </div>
  );
}

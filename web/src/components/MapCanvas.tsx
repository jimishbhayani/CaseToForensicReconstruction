import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DragEvent as ReactDragEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import type {
  Entity,
  EntityKind,
  Landmark,
  MapBounds,
  NarrativeTrack,
  SceneGraph,
  Sightline,
  TimelineEvent,
} from '../types';
import { ENTITY_COLORS, eventColor, landmarkColor, trackColor } from '../lib/colors';
import {
  formatCoordinate,
  formatDuration,
  formatGridLabel,
  formatMeters,
} from '../lib/format';
import { poseAt, type Pose, type PosePoint } from '../lib/interpolate';
import {
  arrowHeadPoints,
  clampView,
  niceStep,
  polylinePath,
  stepsBetween,
  zoomAt,
  type ViewBox,
} from '../lib/map';
import {
  activeEventAt,
  clockAt,
  entityPosePoints,
  timedEvents,
  trackPosePoints,
} from '../lib/timeline';

interface MapCanvasProps {
  scene: SceneGraph;
  time: number;
  visibleTrackIds: Set<string>;
  onSeek: (time: number, eventId?: string) => void;
  onDropFile?: (file: File) => void;
}

export function MapCanvas({ scene, time, visibleTrackIds, onSeek, onDropFile }: MapCanvasProps) {
  const bounds = scene.map_bounds;
  const initialView = useMemo<ViewBox>(
    () => ({
      x: bounds.min_x,
      y: -bounds.max_y,
      w: bounds.max_x - bounds.min_x,
      h: bounds.max_y - bounds.min_y,
    }),
    [bounds.min_x, bounds.max_x, bounds.min_y, bounds.max_y],
  );

  const [view, setView] = useState<ViewBox>(initialView);
  const [dragOver, setDragOver] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ start: { x: number; y: number }; origin: ViewBox } | null>(null);

  useEffect(() => setView(initialView), [initialView]);

  const svgBounds = useMemo(
    () => ({ minX: bounds.min_x, maxX: bounds.max_x, minY: -bounds.max_y, maxY: -bounds.min_y }),
    [bounds.min_x, bounds.max_x, bounds.min_y, bounds.max_y],
  );

  const events = useMemo(() => timedEvents(scene), [scene]);
  const entityPoints = useMemo(() => entityPosePoints(scene), [scene]);
  const trackPoints = useMemo(
    () => scene.narrative_tracks.map((track) => ({ track, points: trackPosePoints(track) })),
    [scene],
  );
  const contradictionEventIds = useMemo(
    () => new Set(scene.contradictions.flatMap((contradiction) => contradiction.event_ids)),
    [scene],
  );

  const active = activeEventAt(events, time);
  const clock = clockAt(events, time, scene.forensic_replay);
  const u = view.w / 1000;

  const focus = useMemo(() => {
    if (!active) return null;
    const entityId = active.event.entity_id ?? scene.entities[0]?.id;
    const points = entityId ? entityPoints.get(entityId) : undefined;
    const pose = points ? poseAt(points, time) : null;
    const entity = scene.entities.find((item) => item.id === entityId);
    if (pose) return { ...pose, name: entity?.name ?? entityId ?? 'Entity' };
    return {
      x: active.event.x,
      y: active.event.y,
      z: active.event.z ?? null,
      heading: active.event.heading_deg,
      tilt: active.event.tilt_deg ?? null,
      speed: active.event.speed_mps ?? null,
      name: entity?.name ?? active.event.id,
    } satisfies Pose & { name: string };
  }, [active, entityPoints, time, scene.entities]);

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const transformed = point.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const point = clientToSvg(event.clientX, event.clientY);
      if (!point) return;
      const factor = Math.exp(event.deltaY * 0.0012);
      setView((current) =>
        clampView(zoomAt(current, point, factor, initialView.w / 60, initialView.w * 1.4), svgBounds),
      );
    };
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [clientToSvg, initialView.w, svgBounds]);

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const target = event.target as Element;
    if (target.closest('[data-interactive]')) return;
    const point = clientToSvg(event.clientX, event.clientY);
    if (!point) return;
    dragRef.current = { start: point, origin: view };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = clientToSvg(event.clientX, event.clientY);
    if (!point) return;
    setView(
      clampView(
        {
          ...drag.origin,
          x: drag.origin.x - (point.x - drag.start.x),
          y: drag.origin.y - (point.y - drag.start.y),
        },
        svgBounds,
      ),
    );
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const zoomBy = (factor: number) => {
    setView((current) =>
      clampView(
        zoomAt(
          current,
          { x: current.x + current.w / 2, y: current.y + current.h / 2 },
          factor,
          initialView.w / 60,
          initialView.w * 1.4,
        ),
        svgBounds,
      ),
    );
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file && onDropFile) onDropFile(file);
  };

  return (
    <div
      className={`map-canvas${dragOver ? ' drag-over' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <svg
        ref={svgRef}
        className="map-svg"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => setView(initialView)}
        role="application"
        aria-label="Forensic reconstruction map"
      >
        <rect x={view.x} y={view.y} width={view.w} height={view.h} fill="#05090c" />
        <rect
          x={bounds.min_x}
          y={-bounds.max_y}
          width={bounds.max_x - bounds.min_x}
          height={bounds.max_y - bounds.min_y}
          fill="#071015"
        />
        <GridLayer bounds={bounds} view={view} u={u} />

        <g className="layer-landmarks">
          {scene.landmarks.map((landmark, index) => (
            <LandmarkNode key={landmark.id} landmark={landmark} index={index} u={u} />
          ))}
        </g>

        <g className="layer-sightlines">
          {events.flatMap(({ event, t }) =>
            event.sightlines.map((sightline, index) => (
              <SightlineRay
                key={`${event.id}-sightline-${index}`}
                sightline={sightline}
                event={event}
                eventTime={t}
                time={time}
                scene={scene}
                entityPoints={entityPoints}
                u={u}
              />
            )),
          )}
        </g>

        <g className="layer-tracks">
          {trackPoints
            .filter(({ track }) => visibleTrackIds.has(track.id))
            .map(({ track, points }) => (
              <TrackLine key={track.id} track={track} points={points} time={time} u={u} />
            ))}
        </g>

        <g className="layer-entities">
          {scene.entities.map((entity, index) => (
            <EntityNode
              key={entity.id}
              entity={entity}
              points={entityPoints.get(entity.id)}
              time={time}
              u={u}
              color={entity.color ?? ENTITY_COLORS[index % ENTITY_COLORS.length]}
            />
          ))}
        </g>

        <g className="layer-events">
          {events.map(({ event, t }) => (
            <EventNode
              key={event.id}
              event={event}
              t={t}
              u={u}
              active={active?.event.id === event.id}
              contradiction={contradictionEventIds.has(event.id)}
              onSeek={onSeek}
            />
          ))}
        </g>

        <ScaleBar view={view} u={u} />
      </svg>

      <div className="map-controls">
        <button type="button" onClick={() => zoomBy(0.7)} title="Zoom in" aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoomBy(1.4)} title="Zoom out" aria-label="Zoom out">
          −
        </button>
        <button type="button" onClick={() => setView(initialView)} title="Fit map" aria-label="Fit map">
          ⤢
        </button>
      </div>

      <Compass northAxisDeg={bounds.north_axis_deg ?? 0} />

      <div className="map-hud">
        <div className="hud-head">
          <span className="hud-clock">{clock}</span>
          <span className="hud-elapsed">{formatDuration(time)}</span>
          <span className="hud-entity">{focus?.name ?? 'No entity'}</span>
        </div>
        <div className="hud-grid">
          <HudCell label="ALT" value={focus?.z != null ? `${Math.round(focus.z)} m` : '—'} />
          <HudCell label="TILT" value={focus?.tilt != null ? `${focus.tilt.toFixed(1)}°` : '—'} />
          <HudCell label="SPD" value={focus?.speed != null ? `${focus.speed.toFixed(0)} m/s` : '—'} />
          <HudCell label="HDG" value={focus ? `${Math.round(focus.heading)}°` : '—'} />
        </div>
        <div className="hud-coords">{focus ? formatCoordinate(focus.x, focus.y) : 'E 0 m · N 0 m'}</div>
      </div>

      {dragOver && <div className="map-drop-overlay">DROP .scene.json TO LOAD</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Grid                                                                */
/* ------------------------------------------------------------------ */

function GridLayer({ bounds, view, u }: { bounds: MapBounds; view: ViewBox; u: number }) {
  const majorStep = niceStep(view.w / 12);
  const minorStep = majorStep / 5;
  const xMin = Math.max(bounds.min_x, view.x);
  const xMax = Math.min(bounds.max_x, view.x + view.w);
  const yMin = Math.max(bounds.min_y, -(view.y + view.h));
  const yMax = Math.min(bounds.max_y, -view.y);

  const verticalMajor = stepsBetween(xMin, xMax, majorStep);
  const horizontalMajor = stepsBetween(yMin, yMax, majorStep);
  const verticalMinor = stepsBetween(xMin, xMax, minorStep);
  const horizontalMinor = stepsBetween(yMin, yMax, minorStep);

  const isMajor = (value: number) => Math.abs(value / majorStep - Math.round(value / majorStep)) < 1e-6;
  const top = -bounds.max_y;
  const bottom = -bounds.min_y;
  const left = bounds.min_x;
  const right = bounds.max_x;
  const labelY = view.y + view.h - 5 * u;
  const labelX = view.x + 5 * u;

  return (
    <g className="grid-layer" aria-hidden="true">
      {verticalMinor.filter((x) => !isMajor(x)).map((x) => (
        <line key={`vx-${x}`} x1={x} y1={top} x2={x} y2={bottom} stroke="#122029" strokeWidth={0.7 * u} />
      ))}
      {horizontalMinor.filter((y) => !isMajor(y)).map((y) => (
        <line key={`hy-${y}`} x1={left} y1={-y} x2={right} y2={-y} stroke="#122029" strokeWidth={0.7 * u} />
      ))}
      {verticalMajor.map((x) => (
        <line key={`vm-${x}`} x1={x} y1={top} x2={x} y2={bottom} stroke="#1b2e3a" strokeWidth={0.9 * u} />
      ))}
      {horizontalMajor.map((y) => (
        <line key={`hm-${y}`} x1={left} y1={-y} x2={right} y2={-y} stroke="#1b2e3a" strokeWidth={0.9 * u} />
      ))}

      {verticalMajor.map((x) => (
        <text key={`vl-${x}`} x={x} y={labelY} textAnchor="middle" fontSize={8.5 * u} fill="#3f5563" fontFamily="var(--mono)">
          {formatGridLabel(x)}
        </text>
      ))}
      {horizontalMajor.map((y) => (
        <text key={`hl-${y}`} x={labelX} y={-y + 3 * u} textAnchor="start" fontSize={8.5 * u} fill="#3f5563" fontFamily="var(--mono)">
          {formatGridLabel(y)}
        </text>
      ))}

      {bounds.min_x <= 0 && bounds.max_x >= 0 && (
        <line x1={0} y1={top} x2={0} y2={bottom} stroke="#2d5668" strokeWidth={1.1 * u} opacity={0.6} />
      )}
      {bounds.min_y <= 0 && bounds.max_y >= 0 && (
        <line x1={left} y1={0} x2={right} y2={0} stroke="#2d5668" strokeWidth={1.1 * u} opacity={0.6} />
      )}

      <rect
        x={bounds.min_x}
        y={-bounds.max_y}
        width={bounds.max_x - bounds.min_x}
        height={bounds.max_y - bounds.min_y}
        fill="none"
        stroke="#263b49"
        strokeWidth={1.4 * u}
      />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Landmarks                                                           */
/* ------------------------------------------------------------------ */

function LandmarkNode({ landmark, index, u }: { landmark: Landmark; index: number; u: number }) {
  const color = landmarkColor(landmark.kind);
  const x = landmark.x;
  const y = -landmark.y;
  const labelOffset = index % 2 === 0 ? -7 : 12;

  return (
    <g className="landmark-node">
      {landmark.uncertainty_m != null && landmark.uncertainty_m > 0 && (
        <circle
          cx={x}
          cy={y}
          r={landmark.uncertainty_m}
          fill={color}
          fillOpacity={0.025}
          stroke={color}
          strokeOpacity={0.16}
          strokeWidth={0.8 * u}
          strokeDasharray={`${4 * u} ${6 * u}`}
        />
      )}
      <g transform={`translate(${x} ${y}) scale(${u})`} stroke={color} strokeWidth={1.3} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <LandmarkGlyph kind={landmark.kind} color={color} />
      </g>
      <text
        x={x + 6 * u}
        y={y + labelOffset * u}
        fontSize={9.5 * u}
        fill={color}
        opacity={0.9}
        fontFamily="var(--sans)"
        paintOrder="stroke"
        stroke="#05090c"
        strokeWidth={3 * u}
      >
        {landmark.name}
      </text>
      <title>
        {landmark.name} · {landmark.kind}
        {landmark.uncertainty_m != null ? ` · ±${formatMeters(landmark.uncertainty_m)}` : ''}
      </title>
    </g>
  );
}

function LandmarkGlyph({ kind, color }: { kind: Landmark['kind']; color: string }) {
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

function entityPose(
  entity: Entity,
  points: PosePoint[] | undefined,
  time: number,
): Pose | null {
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
}: {
  entity: Entity;
  points: PosePoint[] | undefined;
  time: number;
  u: number;
  color: string;
}) {
  const pose = entityPose(entity, points, time);
  if (!pose) return null;

  const trail = (points ?? [])
    .filter((point) => point.t <= time)
    .map((point) => ({ x: point.x, y: -point.y }));
  trail.push({ x: pose.x, y: -pose.y });

  return (
    <g className="entity-node">
      {trail.length > 1 && (
        <path
          d={polylinePath(trail)}
          fill="none"
          stroke={color}
          strokeWidth={1.1 * u}
          strokeDasharray={`${2.5 * u} ${3.5 * u}`}
          opacity={0.4}
        />
      )}
      <g transform={`translate(${pose.x} ${-pose.y})`}>
        <HeadingArrow heading={pose.heading} u={u} color={color} length={12} />
        <g transform={`rotate(${pose.heading}) scale(${u})`}>
          <EntityGlyph kind={entity.kind} color={color} />
        </g>
      </g>
      <text
        x={pose.x + 9 * u}
        y={-pose.y - 8 * u}
        fontSize={9.5 * u}
        fill={color}
        opacity={0.9}
        fontFamily="var(--sans)"
        paintOrder="stroke"
        stroke="#05090c"
        strokeWidth={3 * u}
      >
        {entity.name}
      </text>
      <title>
        {entity.name} · {entity.kind}
        {entity.role ? ` · ${entity.role}` : ''}
      </title>
    </g>
  );
}

function EntityGlyph({ kind, color }: { kind: EntityKind; color: string }) {
  switch (kind) {
    case 'aircraft':
      return (
        <path
          d="M0 -8 L1.6 -2 L8 2.5 L8 4.5 L1.4 2.6 L1 6 L3.2 8 L3.2 9.5 L0 8.4 L-3.2 9.5 L-3.2 8 L-1 6 L-1.4 2.6 L-8 4.5 L-8 2.5 L-1.6 -2 Z"
          fill={color}
          stroke="#041014"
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
  const travelled = points
    .filter((point) => point.t <= time)
    .map((point) => ({ x: point.x, y: -point.y }));
  const pose = poseAt(points, time);
  if (pose) travelled.push({ x: pose.x, y: -pose.y });

  return (
    <g className="track-line">
      {full.length > 1 && (
        <path
          d={polylinePath(full)}
          fill="none"
          stroke={color}
          strokeWidth={1 * u}
          strokeDasharray={`${3 * u} ${5 * u}`}
          opacity={0.22}
        />
      )}
      {travelled.length > 1 && (
        <path d={polylinePath(travelled)} fill="none" stroke={color} strokeWidth={1.8 * u} opacity={0.9} />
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
            stroke="#05090c"
            strokeWidth={1 * u}
          />
          <HeadingArrow heading={pose.heading} u={u} color={color} length={14} />
        </g>
      )}
      <title>
        {track.label} · {track.account_type} · {track.source_name} · confidence{' '}
        {Math.round(track.confidence * 100)}%
      </title>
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
      <line x1={0} y1={0} x2={dx} y2={dy} stroke={color} strokeWidth={1.3 * u} opacity={0.9} />
      <polygon points={arrowHeadPoints(dx, dy, angle, 3.6 * u)} fill={color} opacity={0.9} />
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
    const planRange =
      sightline.range_m * Math.cos(((sightline.elevation_deg ?? 0) * Math.PI) / 180);
    return {
      x: event.x + Math.sin(radians) * planRange,
      y: event.y + Math.cos(radians) * planRange,
    };
  }
  return null;
}

function blockerPosition(
  blockedBy: string | null | undefined,
  time: number,
  scene: SceneGraph,
  entityPoints: Map<string, PosePoint[]>,
): { x: number; y: number } | null {
  if (!blockedBy) return null;
  const entity = scene.entities.find((item) => item.id === blockedBy);
  if (entity) {
    const pose = entityPose(entity, entityPoints.get(blockedBy), time);
    if (pose) return { x: pose.x, y: pose.y };
  }
  const landmark = scene.landmarks.find((item) => item.id === blockedBy);
  if (landmark) return { x: landmark.x, y: landmark.y };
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
  const color = blocked ? '#ff5a6a' : '#4fd8ff';
  const angle = Math.atan2(ey - sy, ex - sx);
  const opacity = Math.max(0.14, Math.min(1, 0.95 - Math.abs(time - eventTime) / 400));
  const blocker = blocked ? blockerPosition(sightline.blocked_by, time, scene, entityPoints) : null;
  const markX = blocker ? blocker.x : (sx + ex) / 2;
  const markY = blocker ? -blocker.y : (sy + ey) / 2;

  return (
    <g className={`sightline${blocked ? ' blocked' : ''}`} opacity={opacity}>
      <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={color} strokeWidth={5 * u} strokeOpacity={0.13} strokeLinecap="round" />
      <line
        x1={sx}
        y1={sy}
        x2={ex}
        y2={ey}
        stroke={color}
        strokeWidth={1.3 * u}
        strokeDasharray={blocked ? `${5 * u} ${4 * u}` : undefined}
        strokeLinecap="round"
      />
      <circle cx={sx} cy={sy} r={2.2 * u} fill={color} />
      {!blocked && <polygon points={arrowHeadPoints(ex, ey, angle, 4 * u)} fill={color} />}
      {blocked && (
        <>
          <g transform={`translate(${markX} ${markY})`} stroke={color} strokeWidth={1.6 * u} strokeLinecap="round">
            <line x1={-3.5 * u} y1={-3.5 * u} x2={3.5 * u} y2={3.5 * u} />
            <line x1={-3.5 * u} y1={3.5 * u} x2={3.5 * u} y2={-3.5 * u} />
          </g>
          <text
            x={(sx + ex) / 2 + 5 * u}
            y={(sy + ey) / 2 - 5 * u}
            fontSize={8 * u}
            fill={color}
            fontFamily="var(--mono)"
            letterSpacing={0.5 * u}
          >
            BLOCKED
          </text>
        </>
      )}
      <title>
        {sightline.description ?? 'Sightline'} · bearing {sightline.bearing_deg}° · elevation{' '}
        {sightline.elevation_deg ?? 0}°
        {sightline.range_m != null ? ` · range ${formatMeters(sightline.range_m)}` : ''}
        {blocked ? ` · BLOCKED${sightline.blocked_by ? ` by ${sightline.blocked_by}` : ''}` : ''}
      </title>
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
  onSeek,
}: {
  event: TimelineEvent;
  t: number;
  u: number;
  active: boolean;
  contradiction: boolean;
  onSeek: (time: number, eventId?: string) => void;
}) {
  const color = eventColor(event.kind);
  const x = event.x;
  const y = -event.y;

  return (
    <g
      className={`event-node${active ? ' active' : ''}`}
      data-interactive="true"
      role="button"
      tabIndex={0}
      onClick={(clickEvent) => {
        clickEvent.stopPropagation();
        onSeek(t, event.id);
      }}
      onKeyDown={(keyEvent) => {
        if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
          keyEvent.preventDefault();
          onSeek(t, event.id);
        }
      }}
    >
      {contradiction && (
        <circle
          cx={x}
          cy={y}
          r={8 * u}
          fill="none"
          stroke="#ff5a6a"
          strokeWidth={1 * u}
          strokeDasharray={`${2 * u} ${2 * u}`}
          opacity={0.75}
        />
      )}
      {active && (
        <>
          <circle cx={x} cy={y} r={7 * u} fill="none" stroke="#e8f6ff" strokeWidth={1 * u} opacity={0.55} className="event-active-ring" />
          <circle cx={x} cy={y} r={12 * u} fill="none" stroke={color} strokeWidth={0.7 * u} opacity={0.22} />
        </>
      )}
      <circle cx={x} cy={y} r={(active ? 4.5 : 3) * u} fill={color} stroke="#04080b" strokeWidth={1.2 * u} />
      {active && (
        <text
          x={x}
          y={y - 10 * u}
          textAnchor="middle"
          fontSize={10 * u}
          fill="#dff3ff"
          fontFamily="var(--mono)"
          paintOrder="stroke"
          stroke="#05090c"
          strokeWidth={3 * u}
        >
          {formatDuration(t)} · {event.kind}
        </text>
      )}
      <title>
        {event.id} · {event.time} · {event.kind}
        {event.description ? ` · ${event.description}` : ''}
      </title>
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Overlays                                                            */
/* ------------------------------------------------------------------ */

function ScaleBar({ view, u }: { view: ViewBox; u: number }) {
  const length = niceStep(view.w * 0.16);
  const x2 = view.x + view.w * 0.985;
  const x1 = x2 - length;
  const y = view.y + view.h * 0.965;

  return (
    <g className="scale-bar" pointerEvents="none" aria-hidden="true">
      <line x1={x1} y1={y} x2={x2} y2={y} stroke="#7f93a3" strokeWidth={1.6 * u} />
      <line x1={x1} y1={y - 4 * u} x2={x1} y2={y + 4 * u} stroke="#7f93a3" strokeWidth={1.6 * u} />
      <line x1={x2} y1={y - 4 * u} x2={x2} y2={y + 4 * u} stroke="#7f93a3" strokeWidth={1.6 * u} />
      <text x={(x1 + x2) / 2} y={y - 6 * u} textAnchor="middle" fontSize={9 * u} fill="#7f93a3" fontFamily="var(--mono)">
        {formatMeters(length)}
      </text>
    </g>
  );
}

function Compass({ northAxisDeg }: { northAxisDeg: number }) {
  return (
    <div className="map-compass" title={`North indicator · +y axis is ${northAxisDeg}° from north`}>
      <svg viewBox="-32 -32 64 64" aria-label="Compass north indicator">
        <circle r={27} fill="rgba(5,10,14,0.82)" stroke="#233441" strokeWidth="1" />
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
              stroke="#2c4150"
              strokeWidth="1"
            />
          );
        })}
        <g transform={`rotate(${-northAxisDeg})`}>
          <path d="M0 -19 L4.5 4 L0 0.5 L-4.5 4 Z" fill="#ff5a6a" />
          <path d="M0 19 L3.5 2 L0 4 L-3.5 2 Z" fill="#4a5f6d" />
          <text y={-21.5} textAnchor="middle" fontSize="7.5" fill="#dbeaf3" fontFamily="var(--mono)">
            N
          </text>
        </g>
        <circle r={1.8} fill="#4fd8ff" />
      </svg>
    </div>
  );
}

function HudCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="hud-cell">
      <span className="hud-label">{label}</span>
      <span className="hud-value">{value}</span>
    </div>
  );
}

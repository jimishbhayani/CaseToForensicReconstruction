import type {
  CaseMeta,
  CompartmentDef,
  ForensicKeyframe,
  ForensicReplay,
  MapBounds,
  SceneGraph,
  StructureKind,
  StructureProfile,
} from '../types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

const STRUCTURE_KINDS: StructureKind[] = ['ship', 'aircraft', 'bridge_channel'];

/**
 * Forensic replays are optional and newer than the base schema, so tolerate a
 * missing/malformed block (return null) and fill the per-keyframe collections
 * that the renderer assumes exist.
 */
function normalizeForensicReplay(value: unknown): ForensicReplay | null {
  if (!isRecord(value) || !isRecord(value.profile)) return null;
  const rawProfile = value.profile;
  const kind = STRUCTURE_KINDS.includes(rawProfile.kind as StructureKind)
    ? (rawProfile.kind as StructureKind)
    : null;
  const length = finiteNumber(rawProfile.length_m);
  const beam = finiteNumber(rawProfile.beam_or_span_m);
  const height = finiteNumber(rawProfile.height_m);
  if (!kind || length == null || beam == null || height == null || length <= 0 || beam <= 0 || height <= 0) {
    return null;
  }

  const compartments: CompartmentDef[] = Array.isArray(rawProfile.compartments)
    ? rawProfile.compartments.filter(isRecord).flatMap((item, index) => {
        const start = finiteNumber(item.x_start_frac);
        const end = finiteNumber(item.x_end_frac);
        if (start == null || end == null) return [];
        return [
          {
            id: typeof item.id === 'string' ? item.id : `compartment_${index}`,
            name: typeof item.name === 'string' ? item.name : `Compartment ${index + 1}`,
            x_start_frac: start,
            x_end_frac: end,
            label: typeof item.label === 'string' ? item.label : '',
          },
        ];
      })
    : [];

  const profile: StructureProfile = {
    kind,
    length_m: length,
    beam_or_span_m: beam,
    height_m: height,
    funnel_or_engine_count: Math.max(0, Math.round(finiteNumber(rawProfile.funnel_or_engine_count) ?? 0)),
    hazard_label: typeof rawProfile.hazard_label === 'string' ? rawProfile.hazard_label : null,
    compartments,
  };

  const keyframes: ForensicKeyframe[] = Array.isArray(value.keyframes)
    ? value.keyframes.filter(isRecord).flatMap((item) => {
        const closeX = finiteNumber(item.close_x_m);
        const closeY = finiteNumber(item.close_y_m);
        if (closeX == null || closeY == null) return [];
        return [
          {
            ...(item as unknown as ForensicKeyframe),
            close_x_m: closeX,
            close_y_m: closeY,
            time: typeof item.time === 'string' ? item.time : '',
            label: typeof item.label === 'string' ? item.label : 'Forensic step',
            flooded_compartments: Array.isArray(item.flooded_compartments)
              ? item.flooded_compartments.filter((id): id is string => typeof id === 'string')
              : [],
            evidence: Array.isArray(item.evidence) ? (item.evidence as ForensicKeyframe['evidence']) : [],
          },
        ];
      })
    : [];

  return {
    profile,
    close_bounds_m: finiteNumber(value.close_bounds_m) ?? undefined,
    keyframes,
  };
}

/**
 * Runtime guard for user-supplied .scene.json files. Fills optional collections
 * with schema defaults so a partially-sparse but valid scene still renders.
 */
export function normalizeScene(value: unknown): SceneGraph {
  if (!isRecord(value)) throw new Error('expected a JSON object');

  const mapBounds = value.map_bounds;
  if (!isRecord(mapBounds)) throw new Error('missing map_bounds');
  for (const key of ['min_x', 'max_x', 'min_y', 'max_y'] as const) {
    if (typeof mapBounds[key] !== 'number' || !Number.isFinite(mapBounds[key])) {
      throw new Error(`map_bounds.${key} must be a finite number`);
    }
  }
  if ((mapBounds.max_x as number) <= (mapBounds.min_x as number)) {
    throw new Error('map_bounds.max_x must be greater than min_x');
  }
  if ((mapBounds.max_y as number) <= (mapBounds.min_y as number)) {
    throw new Error('map_bounds.max_y must be greater than min_y');
  }

  if (!Array.isArray(value.entities) || value.entities.length === 0) {
    throw new Error('entities must be a non-empty array');
  }
  if (!Array.isArray(value.timeline_events) || value.timeline_events.length === 0) {
    throw new Error('timeline_events must be a non-empty array');
  }

  const caseMeta = isRecord(value.case_meta) ? value.case_meta : {};
  const meta: CaseMeta = {
    ...(caseMeta as unknown as CaseMeta),
    case_id: typeof caseMeta.case_id === 'string' ? caseMeta.case_id : 'local',
    title: typeof caseMeta.title === 'string' ? caseMeta.title : 'Local scene',
    source_corpus: typeof caseMeta.source_corpus === 'string' ? caseMeta.source_corpus : 'local',
  };

  const bounds: MapBounds = {
    ...(mapBounds as unknown as MapBounds),
    units: 'meters',
    north_axis_deg: typeof mapBounds.north_axis_deg === 'number' ? mapBounds.north_axis_deg : 0,
    origin_description:
      typeof mapBounds.origin_description === 'string'
        ? mapBounds.origin_description
        : 'Local planar frame; +x east, +y north, meters.',
  };

  const timelineEvents = (value.timeline_events as SceneGraph['timeline_events']).map((event) => ({
    ...event,
    sightlines: Array.isArray(event.sightlines)
      ? event.sightlines.map((sightline) => ({
          ...sightline,
          evidence: Array.isArray(sightline.evidence) ? sightline.evidence : [],
        }))
      : [],
    evidence: Array.isArray(event.evidence) ? event.evidence : [],
  }));

  return {
    schema_version: '1.0',
    case_meta: meta,
    map_bounds: bounds,
    landmarks: Array.isArray(value.landmarks)
      ? value.landmarks.map((landmark) => ({
          ...(landmark as SceneGraph['landmarks'][number]),
          evidence: Array.isArray((landmark as SceneGraph['landmarks'][number]).evidence)
            ? (landmark as SceneGraph['landmarks'][number]).evidence
            : [],
        }))
      : [],
    entities: (value.entities as SceneGraph['entities']).map((entity) => ({
      ...entity,
      evidence: Array.isArray(entity.evidence) ? entity.evidence : [],
    })),
    timeline_events: timelineEvents,
    narrative_tracks: Array.isArray(value.narrative_tracks)
      ? (value.narrative_tracks as SceneGraph['narrative_tracks']).map((track) => ({
          ...track,
          evidence: Array.isArray(track.evidence) ? track.evidence : [],
        }))
      : [],
    contradictions: Array.isArray(value.contradictions)
      ? (value.contradictions as SceneGraph['contradictions']).map((contradiction) => ({
          ...contradiction,
          evidence: Array.isArray(contradiction.evidence) ? contradiction.evidence : [],
        }))
      : [],
    forensic_replay: normalizeForensicReplay(value.forensic_replay),
    stats: isRecord(value.stats) ? (value.stats as SceneGraph['stats']) : {},
  };
}

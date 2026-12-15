import type { CaseMeta, MapBounds, SceneGraph } from '../types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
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
    stats: isRecord(value.stats) ? (value.stats as SceneGraph['stats']) : {},
  };
}

/**
 * Resolves the display facts for an exhibit.
 *
 * A SceneGraph already carries the reconstruction counts, so those are always
 * derived from the scene. Numbers that live outside the graph (blinded corpus
 * size, cold-run cost, quality scores, retrieval baseline) are looked up for
 * known cases and may be overridden through `CaseExhibitProps.facts`.
 */

import type { BenchmarkSnapshot, ExhibitFacts, SceneGraph } from './types';

/** Verified Flight 1549 exhibit numbers (NTSB DCA09MA026). */
const FLIGHT1549_FACTS: ExhibitFacts = {
  corpus_documents: 112,
  content_tokens: 2_460_635,
  anchored_tokens: 2_577_644,
  run_cost_usd: 0.29,
  docket_id: 'NTSB DCA09MA026',
  case_summary:
    'Jan 15, 2009 · New York: Dual bird strikes disabled both engines after takeoff; Captain Sullenberger ditched Airbus A320 Flight 1549 on the Hudson River with all 155 aboard surviving.',
  snap: {
    model: 'SubQ Snap 1.3',
    score: 2.35,
    max: 3,
    spatial: 2.14,
    quality_label: 'Solid',
  },
  rag: {
    label: '64K BM25 RAG',
    context_tokens: 63_993,
    pct_corpus: 2.5,
    events: 8,
    sightlines: 0,
    contradictions: 2,
  },
  demo_url: 'jimishbhayani.github.io/docket-replay',
  record_legend: [
    '1 Hz FDR TELEMETRY',
    'ATC TRANSCRIPTS',
    'CREW & WITNESS INTERVIEWS',
    'HOUSE AVIATION HEARING · FEB 24 2009',
  ],
  context_questions: [
    {
      title: 'BIRD-STRIKE ALTITUDE',
      sources: ['FDR 1 Hz', 'ATC RADAR', 'CREW REPORT'],
      note: 'Three clocks, three altitudes, one ingestion.',
    },
    {
      title: 'DITCHING FLARE',
      sources: ['FDR PITCH TRACE', 'STRUCTURAL MARKS', 'CVR'],
      note: 'What the aircraft did versus what it recorded.',
    },
    {
      title: 'CREW vs WITNESS ACCOUNTS',
      sources: ['FLIGHT CREW', 'CABIN CREW', 'GROUND WITNESSES'],
      note: 'Ninety seconds told several different ways.',
    },
  ],
};

const KNOWN_CASES: Record<string, ExhibitFacts> = {
  flight1549: FLIGHT1549_FACTS,
};

function deriveSavant(scene: SceneGraph): BenchmarkSnapshot {
  const sightlines =
    scene.stats.sightline_count ??
    scene.timeline_events.reduce((sum, event) => sum + event.sightlines.length, 0);
  return {
    label: '1-Pass Savant · 4M',
    events: scene.timeline_events.length,
    sightlines,
    contradictions: scene.contradictions.length,
    documents: scene.stats.source_documents,
    context_tokens: scene.stats.source_tokens ?? undefined,
  };
}

/** Merge scene-derived values with known-case facts and explicit overrides. */
export function resolveExhibitFacts(
  scene: SceneGraph,
  override?: ExhibitFacts | null,
): ExhibitFacts {
  const derived: ExhibitFacts = {
    corpus_documents: scene.stats.source_documents,
    content_tokens: scene.stats.source_tokens ?? undefined,
    anchored_tokens: scene.stats.source_tokens ?? undefined,
    docket_id: scene.case_meta.case_id.toUpperCase(),
    savant: deriveSavant(scene),
  };
  const known = KNOWN_CASES[scene.case_meta.case_id] ?? {};
  return { ...derived, ...known, ...(override ?? {}) };
}

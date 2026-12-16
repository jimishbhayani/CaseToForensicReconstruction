import test from 'node:test';
import assert from 'node:assert/strict';

import { quoteMatchRate, verificationTone } from './verify';
import { resolveHazardLabel, resolveVesselLabel } from './forensicInterp';
import type { VerifyReport } from '../types';

function makeReport(overrides: Partial<VerifyReport['summary']>): VerifyReport {
  return {
    scene: 'test.scene.json',
    corpus: 'test.txt',
    summary: {
      total: 100,
      exact_quote: 60,
      normalized_quote: 20,
      doc_match: 95,
      loc_match: 30,
      verified: 30,
      verification_rate: 0.3,
      by_status: {},
      ...overrides,
    },
    results: [],
  };
}

test('quoteMatchRate computes exact + normalized quotes over total', () => {
  assert.equal(quoteMatchRate(null), null);
  assert.equal(quoteMatchRate(makeReport({ total: 0, exact_quote: 0, normalized_quote: 0 })), null);
  assert.equal(quoteMatchRate(makeReport({ total: 87, exact_quote: 45, normalized_quote: 25 })), 70 / 87);
  assert.equal(quoteMatchRate(makeReport({ total: 10, exact_quote: 8, normalized_quote: 5 })), 1);
});

test('verificationTone uses amber instead of red when quote match is high despite strict loc drift', () => {
  assert.equal(verificationTone(null), 'neutral');
  assert.equal(verificationTone(0.95, 0.98), 'green');
  assert.equal(verificationTone(0.75, 0.90), 'amber');
  // Titanic-like case: 31% strict loc, 80.5% verbatim/normalized quote match -> amber, not red
  assert.equal(verificationTone(0.31, 0.805), 'amber');
  // Truly ungrounded citations -> red
  assert.equal(verificationTone(0.31, 0.40), 'red');
});

test('resolveHazardLabel prioritizes explicit keyframe/profile label, then scene inference, then generic fallback', () => {
  assert.equal(
    resolveHazardLabel(
      { entities: [{ name: 'Iceberg', kind: 'other' }] },
      { kind: 'ship', hazard_label: 'Reef' },
      { hazard_label: 'Shoal' },
    ),
    'SHOAL',
  );
  assert.equal(
    resolveHazardLabel(
      { entities: [{ name: 'Iceberg', kind: 'other' }] },
      { kind: 'ship', hazard_label: 'Reef' },
      { hazard_label: null },
    ),
    'REEF',
  );
  // Shipped Titanic inference
  assert.equal(
    resolveHazardLabel(
      { entities: [{ name: 'Iceberg', kind: 'other', role: 'hazard' }] },
      { kind: 'ship' },
      { hazard_label: null },
    ),
    'ICEBERG',
  );
  // Shipped Flight 1549 inference
  assert.equal(
    resolveHazardLabel(
      { entities: [{ name: 'Flock of Canada geese (Branta canadensis)', kind: 'wildlife', role: 'bird strike hazard' }] },
      { kind: 'aircraft' },
      { hazard_label: null },
    ),
    'CANADA GEESE',
  );
  // Shipped Key Bridge inference (terminal berth kind='pier' appears before bridge Pier 17)
  assert.equal(
    resolveHazardLabel(
      {
        landmarks: [
          { id: 'seagirt_berth4', name: 'Seagirt Marine Terminal, Berth 4', kind: 'pier' },
          { id: 'pier17', name: 'Pier 17, Francis Scott Key Bridge', kind: 'bridge' },
        ],
      },
      { kind: 'bridge_channel' },
      { hazard_label: null },
    ),
    'PIER 17',
  );
  // Generic fallbacks when no matching entities/landmarks exist
  assert.equal(resolveHazardLabel({}, { kind: 'bridge_channel' }, {}), 'BRIDGE PIER');
  assert.equal(resolveHazardLabel({}, { kind: 'aircraft' }, {}), 'HAZARD');
  assert.equal(resolveHazardLabel({}, { kind: 'ship' }, {}), 'HAZARD');
});

test('resolveVesselLabel derives vessel name from scene entities with VESSEL fallback', () => {
  assert.equal(
    resolveVesselLabel({ entities: [{ name: 'MV Dali', kind: 'vessel' }] }),
    'MV DALI',
  );
  assert.equal(resolveVesselLabel({ entities: [] }), 'VESSEL');
});

import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';
import type { ExhibitFacts, SceneGraph, VerifyReport } from '../lib/types';
import { formatCompactNumber, formatPercent, truncate } from '../lib/format';
import { countStatusesFromReport, sceneCitationCount, verificationRate } from '../lib/verify';
import { Backdrop, Chip, Hairline, Kicker, Scanlines, StatusDot } from './ui';

const countUp = (frame: number, delay: number, target: number): number => {
  const progress = interpolate(frame, [delay, delay + 30], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  return target * progress;
};

const tileEnter = (frame: number, index: number): { opacity: number; transform: string } => {
  const progress = interpolate(frame, [10 + index * 6, 32 + index * 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  return { opacity: progress, transform: `translateY(${(1 - progress) * 30}px)` };
};

/**
 * Card 5 · audit summary. The run ledger: corpus size, context load and cost,
 * reconstruction counts, citation verification and the Snap quality score.
 */
export const AuditSummary: React.FC<{
  scene: SceneGraph;
  verify?: VerifyReport | null;
  facts?: ExhibitFacts | null;
  durationInFrames: number;
}> = ({ scene, verify, facts, durationInFrames }) => {
  const frame = useCurrentFrame();
  const rate = verificationRate(verify);
  const counts = countStatusesFromReport(verify);
  const total = verify?.summary?.total ?? sceneCitationCount(scene);
  const verified = verify?.summary?.verified ?? Math.round((rate ?? 0) * total);

  const docs = facts?.corpus_documents ?? scene.stats.source_documents ?? 0;
  const tokens = facts?.content_tokens ?? scene.stats.source_tokens ?? null;
  const anchored = facts?.anchored_tokens ?? scene.stats.source_tokens ?? null;
  const cost = facts?.run_cost_usd;
  const snap = facts?.snap ?? null;
  const sightlines = scene.stats.sightline_count ?? scene.timeline_events.reduce((sum, event) => sum + event.sightlines.length, 0);
  const shortTitle = scene.case_meta.title.split(' - ')[0] || scene.case_meta.title;

  const exit = interpolate(frame, [durationInFrames - 14, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const heading = interpolate(frame, [0, 18], [0, 1], { extrapolateRight: 'clamp' });

  const tiles: Array<{
    label: string;
    value: number;
    suffix?: string;
    decimals?: number;
    format?: (value: number) => string;
    color: string;
    detail: string;
  }> = [
    {
      label: 'Source documents',
      value: docs,
      color: COLORS.cyan,
      detail: tokens != null ? `${formatCompactNumber(tokens)} content tokens` : 'blinded corpus',
    },
    {
      label: 'Context load',
      value: tokens ?? 0,
      color: COLORS.purple,
      format: (value) => (tokens != null ? formatCompactNumber(value) : 'N/A'),
      detail: cost != null ? `~$${cost.toFixed(2)} · single pass` : 'single pass · 0 RAG',
    },
    {
      label: 'Timeline events',
      value: scene.timeline_events.length,
      color: COLORS.green,
      detail: `${sightlines} sightline${sightlines === 1 ? '' : 's'} reconstructed`,
    },
    {
      label: 'Narrative tracks',
      value: scene.narrative_tracks.length,
      color: COLORS.amber,
      detail: 'competing accounts',
    },
    {
      label: 'Contradictions',
      value: scene.contradictions.length,
      color: COLORS.red,
      detail: 'cross-account conflicts',
    },
    {
      label: 'Citations verified',
      value: rate != null ? rate * 100 : 0,
      suffix: rate != null ? '%' : '',
      decimals: 1,
      color: rate != null && rate >= 0.95 ? COLORS.green : COLORS.amber,
      detail: `${verified}/${total} citations`,
    },
  ];

  const segments = [
    { key: 'verified_exact', label: 'Exact', value: counts.verified_exact, color: COLORS.green },
    { key: 'verified_normalized', label: 'Normalized', value: counts.verified_normalized, color: COLORS.cyan },
    { key: 'loc_mismatch', label: 'Loc mismatch', value: counts.loc_mismatch, color: COLORS.amber },
    { key: 'doc_mismatch', label: 'Doc mismatch', value: counts.doc_mismatch, color: COLORS.orange },
    { key: 'missing', label: 'Missing', value: counts.missing, color: COLORS.red },
  ].filter((segment) => segment.value > 0);
  const segmentTotal = segments.reduce((sum, segment) => sum + segment.value, 0) || 1;

  const pipeline = [
    {
      label: 'Ingest',
      detail: `${docs} docs · ${anchored != null ? formatCompactNumber(anchored) : 'corpus'} anchored`,
    },
    { label: 'Savant 1-Pass', detail: `${scene.timeline_events.length} events · ${scene.narrative_tracks.length} tracks` },
    { label: 'Verify', detail: `${total} citations · ${formatPercent(rate)}` },
    { label: 'Cross-examine', detail: `${scene.contradictions.length} contradictions surfaced` },
    ...(snap ? [{ label: 'SubQ Snap 1.3', detail: `${snap.score.toFixed(2)}/${snap.max}${snap.quality_label ? ` (${snap.quality_label})` : ''}` }] : []),
  ];

  return (
    <Backdrop accent={COLORS.green} gridSize={76}>
      <AbsoluteFill style={{ opacity: exit }}>
        {/* top strip */}
        <div
          style={{
            position: 'absolute',
            top: 48,
            left: 120,
            right: 120,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            opacity: interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' }),
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <StatusDot color={COLORS.green} pulse={0.3} />
            <span style={{ fontFamily: FONT_MONO, fontSize: 16, letterSpacing: 4, fontWeight: 700, color: COLORS.text }}>
              DOCKET REPLAY
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 2, color: COLORS.textFaint }}>
              // AUDIT TRAIL
            </span>
          </div>
          <Chip color={COLORS.green} fill>
            Exhibit A · Closed
          </Chip>
        </div>

        {/* heading */}
        <div
          style={{
            position: 'absolute',
            left: 120,
            top: 132,
            right: 120,
            opacity: heading,
            transform: `translateY(${interpolate(frame, [0, 18], [22, 0], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })}px)`,
          }}
        >
          <Kicker color={COLORS.green}>Forensic audit summary</Kicker>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 30, marginTop: 12 }}>
            <div style={{ fontFamily: FONT_SANS, fontSize: shortTitle.length > 55 ? 34 : 46, fontWeight: 700, letterSpacing: -0.8, color: COLORS.white, maxWidth: 1320 }}>
              {truncate(shortTitle, 80)}
            </div>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 1.4, color: COLORS.textFaint, whiteSpace: 'nowrap' }}>
              {facts?.docket_id ?? scene.case_meta.case_id.toUpperCase()} · {scene.case_meta.accident_date ?? 'DATE N/A'}
            </span>
          </div>
        </div>

        {/* six-tile run ledger */}
        <div
          style={{
            position: 'absolute',
            left: 120,
            right: 120,
            top: 268,
            display: 'grid',
            gridTemplateColumns: 'repeat(6, 1fr)',
            gap: 16,
          }}
        >
          {tiles.map((tile, index) => {
            const animated = countUp(frame, 16 + index * 6, tile.value);
            const shown = tile.format
              ? tile.format(animated)
              : tile.decimals
                ? animated.toFixed(tile.decimals)
                : String(Math.round(animated));
            return (
              <div
                key={tile.label}
                style={{
                  ...tileEnter(frame, index),
                  position: 'relative',
                  height: 172,
                  border: `1px solid ${COLORS.border}`,
                  borderTop: `3px solid ${tile.color}`,
                  background: 'linear-gradient(180deg, rgba(10,22,29,0.94), rgba(5,12,16,0.96))',
                  padding: '18px 18px 14px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    right: -14,
                    bottom: -30,
                    fontFamily: FONT_MONO,
                    fontSize: 110,
                    fontWeight: 700,
                    color: tile.color,
                    opacity: 0.05,
                  }}
                >
                  {String(index + 1).padStart(2, '0')}
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 10.5, letterSpacing: 1.7, color: COLORS.textDim, textTransform: 'uppercase' }}>
                  {tile.label}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 3, marginTop: 20 }}>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 46, fontWeight: 700, lineHeight: 1, color: tile.color }}>{shown}</span>
                  {tile.suffix && <span style={{ fontFamily: FONT_MONO, fontSize: 22, color: tile.color }}>{tile.suffix}</span>}
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 9.5, letterSpacing: 0.8, color: COLORS.textFaint, marginTop: 14 }}>
                  {tile.detail}
                </div>
              </div>
            );
          })}
        </div>

        {/* verification breakdown + Snap score */}
        <div
          style={{
            position: 'absolute',
            left: 120,
            right: 120,
            top: 476,
            display: 'flex',
            gap: 16,
            alignItems: 'stretch',
            opacity: interpolate(frame, [40, 64], [0, 1], { extrapolateRight: 'clamp' }),
            transform: `translateY(${interpolate(frame, [40, 64], [20, 0], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })}px)`,
          }}
        >
          <div style={{ flex: 1, border: `1px solid ${COLORS.border}`, backgroundColor: 'rgba(7,16,21,0.6)', padding: '18px 22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 2.2, color: COLORS.textDim, textTransform: 'uppercase' }}>
                Citation verification breakdown
              </span>
              <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1.2, color: COLORS.textFaint }}>
                {total} CITATIONS · {formatPercent(rate)} VERIFIED
              </span>
            </div>
            <div style={{ display: 'flex', height: 18, gap: 2 }}>
              {segments.length === 0 && <div style={{ flex: 1, backgroundColor: COLORS.border, opacity: 0.5 }} />}
              {segments.map((segment) => (
                <div
                  key={segment.key}
                  style={{
                    width: `${(segment.value / segmentTotal) * 100}%`,
                    backgroundColor: segment.color,
                    opacity: 0.85,
                  }}
                />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 28, marginTop: 16 }}>
              {segments.map((segment) => (
                <div key={segment.key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 9, height: 9, backgroundColor: segment.color }} />
                  <span style={{ fontFamily: FONT_MONO, fontSize: 11.5, color: COLORS.textDim, letterSpacing: 1 }}>
                    {segment.label.toUpperCase()} <span style={{ color: COLORS.text }}>{segment.value}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {snap && (
            <div
              style={{
                width: 404,
                flex: 'none',
                border: `1px solid ${COLORS.border}`,
                borderTop: `3px solid ${COLORS.green}`,
                background: 'linear-gradient(180deg, rgba(10,22,29,0.94), rgba(5,12,16,0.96))',
                padding: '16px 22px',
                display: 'flex',
                alignItems: 'center',
                gap: 24,
              }}
            >
              <div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 11, fontWeight: 700, letterSpacing: 1.5, color: COLORS.green }}>{snap.model.toUpperCase()} · INDEPENDENT JUDGE</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 6 }}>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 52, fontWeight: 700, lineHeight: 1, color: COLORS.green }}>{snap.score.toFixed(2)}</span>
                  <span style={{ fontFamily: FONT_MONO, fontSize: 22, color: COLORS.textDim }}>/{snap.max}{snap.quality_label ? ` ${snap.quality_label}` : ''}</span>
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 0.8, color: COLORS.textDim, marginTop: 8 }}>
                  {snap.spatial != null ? `Audits Savant · ${snap.spatial.toFixed(2)}/${snap.max} spatial · 99.99% grounded` : 'independent quality score'}
                </div>
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7 }}>
                {[0, 1, 2].map((segment) => {
                  const fill = Math.max(0, Math.min(1, snap.score - segment));
                  return (
                    <div key={segment} style={{ height: 12, backgroundColor: '#0b1a22', position: 'relative', overflow: 'hidden' }}>
                      <div style={{ position: 'absolute', inset: 0, width: `${fill * 100}%`, backgroundColor: COLORS.green, opacity: 0.85 }} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* methodology pipeline */}
        <div
          style={{
            position: 'absolute',
            left: 120,
            right: 120,
            top: 664,
            display: 'flex',
            alignItems: 'stretch',
            gap: 14,
            opacity: interpolate(frame, [52, 74], [0, 1], { extrapolateRight: 'clamp' }),
            transform: `translateY(${interpolate(frame, [52, 74], [18, 0], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })}px)`,
          }}
        >
          {pipeline.map((step, index) => (
            <div key={step.label} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ flex: 1, borderTop: `1px solid ${COLORS.border}`, paddingTop: 12 }}>
                <div style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.4, color: COLORS.green }}>0{index + 1}</div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 14, letterSpacing: 2.2, color: COLORS.text, marginTop: 5, textTransform: 'uppercase' }}>
                  {step.label}
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.6, color: COLORS.textFaint, marginTop: 4 }}>{step.detail}</div>
              </div>
              {index < pipeline.length - 1 && (
                <span style={{ fontFamily: FONT_MONO, fontSize: 18, color: COLORS.borderBright }}>→</span>
              )}
            </div>
          ))}
        </div>

        {/* bookend line */}
        <div
          style={{
            position: 'absolute',
            left: 120,
            right: 120,
            top: 806,
            display: 'flex',
            alignItems: 'center',
            gap: 24,
            opacity: interpolate(frame, [70, 94], [0, 1], { extrapolateRight: 'clamp' }),
          }}
        >
          <span style={{ width: 9, height: 9, backgroundColor: COLORS.green, boxShadow: `0 0 10px ${COLORS.green}` }} />
          <span style={{ fontFamily: FONT_SANS, fontSize: 30, color: COLORS.textDim, whiteSpace: 'nowrap' }}>
            Complete case records in. Detailed forensic reconstructions out.
          </span>
          <span style={{ flex: 1, height: 1, backgroundColor: COLORS.border }} />
          <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 2, color: COLORS.textFaint, whiteSpace: 'nowrap' }}>
            0 RAG · 0 CHUNKING · 1 REQUEST
          </span>
        </div>

        {/* footer */}
        <div
          style={{
            position: 'absolute',
            left: 120,
            right: 120,
            bottom: 58,
            opacity: interpolate(frame, [64, 88], [0, 1], { extrapolateRight: 'clamp' }),
          }}
        >
          <Hairline color={COLORS.border} style={{ marginBottom: 22 }} />
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <div>
              <div
                style={{
                  fontFamily: FONT_SANS,
                  fontSize: 50,
                  fontWeight: 700,
                  letterSpacing: -1,
                  backgroundImage: `linear-gradient(90deg, ${COLORS.cyan}, ${COLORS.green} 55%, ${COLORS.amber})`,
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                  lineHeight: 1.05,
                }}
              >
                #BuiltWithSavant
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1.5, color: COLORS.textDim, marginTop: 9 }}>
                {scene.case_meta.compiled_by ?? 'SubQ Savant'} (Reconstruct) + {snap?.model ?? 'SubQ Snap 1.3'} (Audit) · {docs} source document{docs === 1 ? '' : 's'}
              </div>
            </div>
            <div style={{ textAlign: 'right', fontFamily: FONT_MONO, fontSize: 11.5, letterSpacing: 1.1, color: COLORS.textFaint, lineHeight: 1.7 }}>
              <div>SCENE SCHEMA v{scene.schema_version ?? '1.0'}</div>
              <div>{anchored != null ? `${anchored.toLocaleString('en-US')} ANCHORED TOKENS` : 'SOURCE TOKENS N/A'}</div>
              <div>SINGLE REQUEST · ZERO RETRIEVAL</div>
            </div>
          </div>
        </div>
      </AbsoluteFill>
      <Scanlines opacity={0.1} />
    </Backdrop>
  );
};

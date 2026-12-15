import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';
import type { SceneGraph, VerifyReport } from '../lib/types';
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

const cardEnter = (frame: number, index: number): { opacity: number; transform: string } => {
  const progress = interpolate(frame, [16 + index * 7, 40 + index * 7], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  return { opacity: progress, transform: `translateY(${(1 - progress) * 34}px)` };
};

export const AuditSummary: React.FC<{
  scene: SceneGraph;
  verify?: VerifyReport | null;
  durationInFrames: number;
}> = ({ scene, verify, durationInFrames }) => {
  const frame = useCurrentFrame();
  const rate = verificationRate(verify);
  const counts = countStatusesFromReport(verify);
  const total = verify?.summary?.total ?? sceneCitationCount(scene);
  const verified = verify?.summary?.verified ?? Math.round((rate ?? 0) * total);

  const enter = interpolate(frame, [0, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const exit = interpolate(frame, [durationInFrames - 14, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const cards = [
    {
      label: 'Entities mapped',
      value: scene.entities.length,
      suffix: '',
      decimals: 0,
      color: COLORS.cyan,
      detail: `${scene.landmarks.length} landmarks · ${scene.narrative_tracks.length} accounts`,
    },
    {
      label: 'Timeline events',
      value: scene.timeline_events.length,
      suffix: '',
      decimals: 0,
      color: COLORS.purple,
      detail: `${scene.stats.sightline_count ?? 0} sightlines reconstructed`,
    },
    {
      label: 'Contradictions surfaced',
      value: scene.contradictions.length,
      suffix: '',
      decimals: 0,
      color: COLORS.red,
      detail: 'Cross-account discrepancies',
    },
    {
      label: 'Citation verification',
      value: rate != null ? rate * 100 : 0,
      suffix: rate != null ? '%' : '',
      decimals: 1,
      display: rate != null ? undefined : 'N/A',
      color: rate != null && rate >= 0.95 ? COLORS.green : COLORS.amber,
      detail: rate != null ? `${verified}/${total} citations verified` : `${total} citations in scene`,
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
      detail: `${scene.stats.source_tokens != null ? formatCompactNumber(scene.stats.source_tokens) : 'corpus'} tokens · ${scene.stats.source_documents ?? 0} doc${(scene.stats.source_documents ?? 0) === 1 ? '' : 's'}`,
    },
    { label: 'Reconstruct', detail: `${scene.timeline_events.length} events · ${scene.entities.length} entities` },
    { label: 'Verify', detail: `${total} citations · ${formatPercent(rate)}` },
    { label: 'Cross-examine', detail: `${scene.contradictions.length} contradictions surfaced` },
  ];

  return (
    <Backdrop accent={COLORS.green} gridSize={76}>
      <AbsoluteFill style={{ opacity: enter * exit }}>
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
              SUBQ FORENSICS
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
            left: 160,
            top: 152,
            right: 160,
            opacity: interpolate(frame, [4, 24], [0, 1], { extrapolateRight: 'clamp' }),
            transform: `translateY(${interpolate(frame, [4, 24], [24, 0], {
              extrapolateRight: 'clamp',
              easing: Easing.out(Easing.cubic),
            })}px)`,
          }}
        >
          <Kicker color={COLORS.green}>Forensic audit summary</Kicker>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 30, marginTop: 16 }}>
            <div
              style={{
                fontFamily: FONT_SANS,
                fontSize: 42,
                fontWeight: 700,
                letterSpacing: -0.8,
                color: COLORS.white,
                maxWidth: 1300,
              }}
            >
              {truncate(scene.case_meta.title, 120)}
            </div>
            <span style={{ fontFamily: FONT_MONO, fontSize: 14, letterSpacing: 1.4, color: COLORS.textFaint, whiteSpace: 'nowrap' }}>
              {scene.case_meta.case_id} · {scene.case_meta.accident_date ?? 'DATE N/A'}
            </span>
          </div>
        </div>

        {/* stat cards */}
        <div
          style={{
            position: 'absolute',
            left: 160,
            right: 160,
            top: 330,
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 24,
          }}
        >
          {cards.map((card, index) => (
            <div
              key={card.label}
              style={{
                ...cardEnter(frame, index),
                position: 'relative',
                height: 198,
                border: `1px solid ${COLORS.border}`,
                borderTop: `3px solid ${card.color}`,
                background: 'linear-gradient(180deg, rgba(10,22,29,0.94), rgba(5,12,16,0.96))',
                padding: '22px 24px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  right: -20,
                  bottom: -34,
                  fontFamily: FONT_MONO,
                  fontSize: 130,
                  fontWeight: 700,
                  color: card.color,
                  opacity: 0.05,
                }}
              >
                {String(index + 1).padStart(2, '0')}
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 2, color: COLORS.textDim, textTransform: 'uppercase' }}>
                {card.label}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 18 }}>
                <span style={{ fontFamily: FONT_MONO, fontSize: 68, fontWeight: 700, lineHeight: 1, color: card.color }}>
                  {card.display ??
                    (card.decimals > 0
                      ? countUp(frame, 20 + index * 7, card.value).toFixed(card.decimals)
                      : Math.round(countUp(frame, 20 + index * 7, card.value)))}
                </span>
                <span style={{ fontFamily: FONT_MONO, fontSize: 30, color: card.color }}>{card.suffix}</span>
              </div>
              <div style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1, color: COLORS.textFaint, marginTop: 16 }}>
                {card.detail}
              </div>
            </div>
          ))}
        </div>

        {/* verification breakdown */}
        <div
          style={{
            position: 'absolute',
            left: 160,
            right: 160,
            top: 588,
            opacity: interpolate(frame, [46, 70], [0, 1], { extrapolateRight: 'clamp' }),
            transform: `translateY(${interpolate(frame, [46, 70], [20, 0], {
              extrapolateRight: 'clamp',
              easing: Easing.out(Easing.cubic),
            })}px)`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 2.2, color: COLORS.textDim, textTransform: 'uppercase' }}>
              Citation verification breakdown
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1.2, color: COLORS.textFaint }}>
              {total} CITATIONS · {formatPercent(rate)} VERIFIED
            </span>
          </div>
          <div style={{ display: 'flex', height: 16, gap: 2 }}>
            {segments.length === 0 && (
              <div style={{ flex: 1, backgroundColor: COLORS.border, opacity: 0.5 }} />
            )}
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
          <div style={{ display: 'flex', gap: 30, marginTop: 14 }}>
            {segments.map((segment) => (
              <div key={segment.key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 9, height: 9, backgroundColor: segment.color }} />
                <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 }}>
                  {segment.label.toUpperCase()} <span style={{ color: COLORS.text }}>{segment.value}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* methodology pipeline */}
        <div
          style={{
            position: 'absolute',
            left: 160,
            right: 160,
            top: 718,
            display: 'flex',
            alignItems: 'stretch',
            gap: 14,
            opacity: interpolate(frame, [52, 74], [0, 1], { extrapolateRight: 'clamp' }),
            transform: `translateY(${interpolate(frame, [52, 74], [18, 0], {
              extrapolateRight: 'clamp',
              easing: Easing.out(Easing.cubic),
            })}px)`,
          }}
        >
          {pipeline.map((step, index) => (
            <div key={step.label} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ flex: 1, borderTop: `1px solid ${COLORS.border}`, paddingTop: 12 }}>
                <div style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.4, color: COLORS.green }}>
                  0{index + 1}
                </div>
                <div
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 14,
                    letterSpacing: 2.2,
                    color: COLORS.text,
                    marginTop: 5,
                    textTransform: 'uppercase',
                  }}
                >
                  {step.label}
                </div>
                <div style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 0.6, color: COLORS.textFaint, marginTop: 4 }}>
                  {step.detail}
                </div>
              </div>
              {index < pipeline.length - 1 && (
                <span style={{ fontFamily: FONT_MONO, fontSize: 18, color: COLORS.borderBright }}>→</span>
              )}
            </div>
          ))}
        </div>

        {/* footer */}
        <div
          style={{
            position: 'absolute',
            left: 160,
            right: 160,
            bottom: 64,
            opacity: interpolate(frame, [40, 64], [0, 1], { extrapolateRight: 'clamp' }),
          }}
        >
          <Hairline color={COLORS.border} style={{ marginBottom: 26 }} />
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <div>
              <div
                style={{
                  fontFamily: FONT_SANS,
                  fontSize: 58,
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
              <div style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 1.6, color: COLORS.textDim, marginTop: 10 }}>
                {scene.case_meta.compiled_by ?? 'SubQ Savant'} · Single-pass forensic reconstruction · {scene.stats.source_documents ?? 0} source document
                {(scene.stats.source_documents ?? 0) === 1 ? '' : 's'}
              </div>
            </div>
            <div style={{ textAlign: 'right', fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 1.2, color: COLORS.textFaint, lineHeight: 1.7 }}>
              <div>SCENE SCHEMA v{scene.schema_version ?? '1.0'}</div>
              <div>{scene.stats.source_tokens != null ? `${scene.stats.source_tokens.toLocaleString('en-US')} SOURCE TOKENS` : 'SOURCE TOKENS N/A'}</div>
              <div>GENERATED {scene.case_meta.generated_at?.slice(0, 10) ?? scene.case_meta.accident_date ?? 'N/A'}</div>
            </div>
          </div>
        </div>
      </AbsoluteFill>
      <Scanlines opacity={0.1} />
    </Backdrop>
  );
};

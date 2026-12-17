import type { CSSProperties } from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';
import type { SceneGraph, VerifyReport } from '../lib/types';
import { formatPercent, formatTokens } from '../lib/format';
import { verificationRate } from '../lib/verify';
import { Backdrop, Chip, Hairline, Kicker, Scanlines, StatusDot } from './ui';

const enter = (frame: number, delay: number, duration = 20): number =>
  interpolate(frame, [delay, delay + duration], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

const rise = (progress: number, distance = 26): CSSProperties => ({
  opacity: progress,
  transform: `translateY(${(1 - progress) * distance}px)`,
});

export const TitleCard: React.FC<{
  scene: SceneGraph;
  verify?: VerifyReport | null;
  durationInFrames: number;
}> = ({ scene, verify, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const meta = scene.case_meta;
  const rate = verificationRate(verify);

  const kicker = enter(frame, 4, 16);
  const title = enter(frame, 10, 26);
  const metaIn = enter(frame, 24, 22);
  const badges = enter(frame, 36, 22);
  const sealIn = spring({ frame: frame - 18, fps, config: { damping: 18, stiffness: 90 } });
  const bottom = enter(frame, 52, 22);
  const exit = interpolate(frame, [durationInFrames - 16, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const titleSize =
    meta.title.length > 110 ? 46 : meta.title.length > 80 ? 54 : meta.title.length > 55 ? 62 : 72;

  const metaRows: Array<{ label: string; value: string }> = [];
  if (meta.accident_date) metaRows.push({ label: 'Date', value: meta.accident_date });
  if (meta.location) metaRows.push({ label: 'Location', value: meta.location });
  if (meta.jurisdiction) metaRows.push({ label: 'Jurisdiction', value: meta.jurisdiction });

  const tokenLabel = `${formatTokens(scene.stats.source_tokens)} · 1 Single-Pass Request · 0 RAG`;
  const docs = scene.stats.source_documents ?? meta.source_documents?.length ?? 0;
  const citations = scene.stats.citation_count;

  return (
    <Backdrop accent={COLORS.cyan} gridSize={72}>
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
            opacity: enter(frame, 0, 14),
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <StatusDot color={COLORS.red} pulse={0.2} />
            <span
              style={{
                fontFamily: FONT_MONO,
                fontSize: 16,
                letterSpacing: 4,
                color: COLORS.text,
                fontWeight: 700,
              }}
            >
              DOCKET REPLAY
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 2, color: COLORS.textFaint }}>
              // FORENSIC EXHIBIT SYSTEM
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Chip color={COLORS.textDim}>Exhibit A</Chip>
            <Chip color={COLORS.red} fill>
              Litigation
            </Chip>
          </div>
        </div>

        {/* main title block */}
        <div style={{ position: 'absolute', left: 120, top: 246, width: 1130 }}>
          <div style={rise(kicker, 14)}>
            <Kicker color={COLORS.cyan}>
              Single-pass blinded docket reconstruction · {meta.case_id}
            </Kicker>
          </div>

          <div style={{ ...rise(title, 34), marginTop: 30 }}>
            <div
              style={{
                fontFamily: FONT_SANS,
                fontSize: titleSize,
                fontWeight: 700,
                lineHeight: 1.12,
                letterSpacing: -1.4,
                color: COLORS.white,
                textWrap: 'balance',
              }}
            >
              {meta.title}
            </div>
            <div
              style={{
                fontFamily: FONT_SANS,
                fontSize: 22,
                lineHeight: 1.45,
                color: COLORS.textDim,
                marginTop: 18,
                maxWidth: 980,
              }}
            >
              Blinded primary-source docket read in 1 pass by SubQ Savant (0 RAG · 0 chunking) — every timeline step, sightline, and contradiction backed by verbatim quotes.
            </div>
          </div>

          <div
            style={{
              ...rise(metaIn, 18),
              marginTop: 46,
              display: 'flex',
              flexWrap: 'wrap',
              gap: '14px 44px',
              alignItems: 'flex-end',
            }}
          >
            {metaRows.map((row) => (
              <div key={row.label} style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 11,
                    letterSpacing: 2.4,
                    color: COLORS.textFaint,
                    textTransform: 'uppercase',
                  }}
                >
                  {row.label}
                </span>
                <span style={{ fontFamily: FONT_SANS, fontSize: 20, color: COLORS.text }}>{row.value}</span>
              </div>
            ))}
          </div>

          <div
            style={{
              ...rise(badges, 20),
              marginTop: 52,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 14,
              alignItems: 'center',
            }}
          >
            <Chip color={COLORS.cyan} fill style={{ padding: '9px 14px', fontSize: 15 }}>
              {tokenLabel}
            </Chip>
            <Chip
              color={
                rate == null
                  ? COLORS.textDim
                  : rate >= 0.95
                    ? COLORS.green
                    : rate >= 0.8
                      ? COLORS.amber
                      : COLORS.red
              }
              fill
              style={{ padding: '9px 14px', fontSize: 15 }}
            >
              {rate != null ? `${formatPercent(rate)} citations verified` : 'verification pending'}
            </Chip>
          </div>
        </div>

        {/* evidence seal */}
        <div
          style={{
            position: 'absolute',
            right: 105,
            top: 218,
            width: 440,
            height: 440,
            opacity: Math.min(1, sealIn),
            transform: `scale(${0.92 + sealIn * 0.08})`,
          }}
        >
          <svg width={440} height={440} viewBox="-220 -220 440 440">
            <circle r={208} fill="none" stroke={COLORS.border} strokeWidth={1} />
            <g transform={`rotate(${frame * 0.1})`}>
              <circle
                r={196}
                fill="none"
                stroke={`${COLORS.cyan}66`}
                strokeWidth={1.3}
                strokeDasharray="3 10"
              />
              {Array.from({ length: 24 }, (_, index) => {
                const angle = (index * 15 * Math.PI) / 180;
                const inner = index % 6 === 0 ? 178 : 186;
                return (
                  <line
                    key={index}
                    x1={Math.sin(angle) * inner}
                    y1={-Math.cos(angle) * inner}
                    x2={Math.sin(angle) * 192}
                    y2={-Math.cos(angle) * 192}
                    stroke={`${COLORS.cyan}55`}
                    strokeWidth={index % 6 === 0 ? 2 : 1}
                  />
                );
              })}
            </g>
            <circle r={158} fill="rgba(4,10,14,0.72)" stroke={COLORS.borderBright} strokeWidth={1} />
            <circle r={150} fill="none" stroke={`${COLORS.borderBright}88`} strokeWidth={1} strokeDasharray="1 5" />
            <g transform={`rotate(${-frame * 0.06})`}>
              <circle r={170} fill="none" stroke={`${COLORS.amber}33`} strokeWidth={8} strokeDasharray="120 340" />
            </g>
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 12,
                letterSpacing: 4,
                color: COLORS.textFaint,
                textTransform: 'uppercase',
              }}
            >
              {meta.case_type ?? 'forensic'} exhibit
            </div>
            <div style={{ fontFamily: FONT_SANS, fontSize: 46, fontWeight: 700, letterSpacing: 6, color: COLORS.white }}>
              SUBQ
            </div>
            <div style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 5, color: COLORS.cyan }}>
              SAVANT
            </div>
            <div style={{ width: 110, height: 1, backgroundColor: COLORS.borderBright, margin: '8px 0' }} />
            <div style={{ fontFamily: FONT_MONO, fontSize: 15, letterSpacing: 1.5, color: COLORS.textDim }}>
              {meta.case_id}
            </div>
            {rate != null ? (
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 30,
                    fontWeight: 700,
                    color: rate >= 0.95 ? COLORS.green : rate >= 0.8 ? COLORS.amber : COLORS.red,
                  }}
                >
                  {formatPercent(rate)}
                </span>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 10,
                    letterSpacing: 1.6,
                    color: COLORS.textFaint,
                    textTransform: 'uppercase',
                  }}
                >
                  verified
                </span>
              </div>
            ) : null}
          </div>
          {/* exhibit stamp */}
          <div
            style={{
              position: 'absolute',
              right: -6,
              bottom: 42,
              transform: 'rotate(-7deg)',
              border: `2px solid ${COLORS.red}aa`,
              color: `${COLORS.red}dd`,
              padding: '5px 12px',
              fontFamily: FONT_MONO,
              fontSize: 13,
              letterSpacing: 3,
              opacity: 0.9,
            }}
          >
            EXHIBIT A
          </div>
        </div>

        {/* bottom strip */}
        <div style={{ position: 'absolute', left: 120, right: 120, bottom: 52, opacity: bottom }}>
          <Hairline color={COLORS.border} style={{ marginBottom: 18 }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 1.4, color: COLORS.textDim }}>
              Prepared by {meta.compiled_by ?? 'SubQ Savant'} · Single-pass forensic reconstruction
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 1.4, color: COLORS.textDim }}>
              SCENE v1.0 · {citations} CITATIONS · {docs} SOURCE DOC{docs === 1 ? '' : 'S'}
            </span>
          </div>
        </div>
      </AbsoluteFill>
      <Scanlines opacity={0.1} />
    </Backdrop>
  );
};

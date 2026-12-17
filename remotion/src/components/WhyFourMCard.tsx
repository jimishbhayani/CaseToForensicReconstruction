import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';
import type { BenchmarkSnapshot, ExhibitFacts, SceneGraph } from '../lib/types';
import { enter, exitFade } from '../lib/animate';
import { Backdrop, Chip, Hairline, Scanlines, StatusDot } from './ui';

/**
 * Card 6 · why the 4M context window matters. A side-by-side benchmark of a
 * 64K BM25 retrieval baseline against the single-pass Savant run.
 */
export const WhyFourMCard: React.FC<{
  scene: SceneGraph;
  facts?: ExhibitFacts | null;
  durationInFrames: number;
}> = ({ scene, facts, durationInFrames }) => {
  const frame = useCurrentFrame();
  const exit = exitFade(frame, durationInFrames, 12);

  const rag = facts?.rag ?? null;
  const savant: BenchmarkSnapshot = facts?.savant ?? {
    label: '1-Pass Savant · 4M',
    events: scene.timeline_events.length,
    sightlines: scene.stats.sightline_count ?? 0,
    contradictions: scene.contradictions.length,
    documents: scene.stats.source_documents,
    context_tokens: scene.stats.source_tokens ?? undefined,
  };
  const savantTokens = facts?.anchored_tokens ?? savant.context_tokens ?? scene.stats.source_tokens ?? null;
  const maxEvents = Math.max(1, savant.events, rag?.events ?? 0);
  const maxSightlines = Math.max(1, savant.sightlines, rag?.sightlines ?? 0);
  const maxContradictions = Math.max(1, savant.contradictions, rag?.contradictions ?? 0);

  const header = enter(frame, 4, 22);
  const meter = enter(frame, 18, 24);
  const left = enter(frame, 30, 24);
  const right = enter(frame, 38, 24);
  const footer = enter(frame, 96, 20);

  const ragWindowPct = rag?.context_tokens && savantTokens ? Math.max(1.1, Math.min(100, (rag.context_tokens / savantTokens) * 100)) : 1.1;

  return (
    <Backdrop accent={COLORS.green} gridSize={64}>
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
            <StatusDot color={COLORS.green} pulse={0.3} />
            <span style={{ fontFamily: FONT_MONO, fontSize: 16, letterSpacing: 4, color: COLORS.text, fontWeight: 700 }}>
              DOCKET REPLAY
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 2, color: COLORS.textFaint }}>
              // WHY 4M CONTEXT
            </span>
          </div>
          <Chip color={COLORS.green} fill>
            Benchmark
          </Chip>
        </div>

        {/* heading */}
        <div style={{ position: 'absolute', left: 120, right: 120, top: 126, opacity: header, transform: `translateY(${(1 - header) * 20}px)` }}>
          <span style={{ fontFamily: FONT_MONO, fontSize: 15, letterSpacing: 5, color: COLORS.green }}>WHY 4M CONTEXT</span>
          <div style={{ fontFamily: FONT_SANS, fontSize: 54, fontWeight: 700, letterSpacing: -1.4, color: COLORS.white, marginTop: 14 }}>
            Retrieval sees slivers. One pass sees the docket.
          </div>
        </div>

        {/* context window meter */}
        <div style={{ position: 'absolute', left: 120, right: 120, top: 268, opacity: meter }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 10 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.8, color: COLORS.textDim }}>
              CONTEXT BUDGET · SAME CORPUS
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.2, color: COLORS.textFaint }}>
              {savantTokens != null ? `${savantTokens.toLocaleString('en-US')} ANCHORED TOKENS` : 'CORPUS TOKENS N/A'}
            </span>
          </div>
          <div style={{ position: 'relative', height: 30, backgroundColor: '#0a1820', border: `1px solid ${COLORS.border}`, overflow: 'hidden' }}>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                width: `${meter * 100}%`,
                background: `linear-gradient(90deg, ${COLORS.cyan}33, ${COLORS.green}44)`,
              }}
            />
            {rag && (
              <>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${ragWindowPct}%`,
                    minWidth: 6,
                    backgroundColor: COLORS.amber,
                    boxShadow: `0 0 14px ${COLORS.amber}`,
                  }}
                />
                <div style={{ position: 'absolute', left: 14, top: 0, bottom: 0, display: 'flex', alignItems: 'center', fontFamily: FONT_MONO, fontSize: 10.5, letterSpacing: 1.4, color: '#071015', fontWeight: 700 }}>
                  64K
                </div>
              </>
            )}
            <div style={{ position: 'absolute', right: 14, top: 0, bottom: 0, display: 'flex', alignItems: 'center', fontFamily: FONT_MONO, fontSize: 10.5, letterSpacing: 1.6, color: COLORS.green }}>
              4M SINGLE PASS · WHOLE CORPUS
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 7 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1, color: COLORS.amber }}>
              {rag ? `${rag.label} · ${rag.pct_corpus != null ? `${rag.pct_corpus}% of corpus` : 'fragment window'}` : 'SINGLE-PASS CONTEXT'}
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1, color: COLORS.textFaint }}>
              WINDOW SHOWN TO SCALE
            </span>
          </div>
        </div>

        {/* comparison panels */}
        <div style={{ position: 'absolute', left: 120, right: 120, top: 398, display: 'flex', alignItems: 'stretch', gap: 20 }}>
          {rag && (
            <BenchmarkPanel
              snapshot={rag}
              color={COLORS.amber}
              note="Fragments retrieved. Links lost."
              subtitle={
                rag.context_tokens != null
                  ? `${rag.context_tokens.toLocaleString('en-US')} tokens${rag.pct_corpus != null ? ` · ${rag.pct_corpus}% of corpus` : ''}`
                  : 'Retrieval baseline'
              }
              maxEvents={maxEvents}
              maxSightlines={maxSightlines}
              maxContradictions={maxContradictions}
              enter={left}
              frame={frame}
              delay={46}
              variant="rag"
            />
          )}
          {rag && (
            <div
              style={{
                width: 54,
                flex: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: left * right,
              }}
            >
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: '50%',
                  border: `1px solid ${COLORS.border}`,
                  backgroundColor: COLORS.panel,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: FONT_MONO,
                  fontSize: 12,
                  letterSpacing: 1,
                  color: COLORS.textDim,
                }}
              >
                VS
              </div>
            </div>
          )}
          <BenchmarkPanel
            snapshot={savant}
            color={COLORS.green}
            note="Whole record. All links kept."
            subtitle={
              savantTokens != null
                ? `${(savantTokens / 1_000_000).toFixed(2)}M tokens · 100% of corpus${savant.documents != null ? ` · ${savant.documents} docs cited` : ''}`
                : 'Single-pass reconstruction'
            }
            maxEvents={maxEvents}
            maxSightlines={maxSightlines}
            maxContradictions={maxContradictions}
            enter={right}
            frame={frame}
            delay={60}
            variant="savant"
            wide={!rag}
          />
        </div>

        {/* deltas + demo url */}
        <div style={{ position: 'absolute', left: 120, right: 120, bottom: 64, opacity: footer }}>
          {rag && (
            <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
              {[
                { label: `+${savant.events - rag.events} events`, color: COLORS.cyan },
                { label: `+${savant.sightlines - rag.sightlines} sightline`, color: COLORS.green },
                { label: `+${savant.contradictions - rag.contradictions} contradictions`, color: COLORS.red },
              ].map((delta) => (
                <span
                  key={delta.label}
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 12,
                    letterSpacing: 1.4,
                    color: delta.color,
                    border: `1px solid ${delta.color}55`,
                    backgroundColor: `${delta.color}12`,
                    padding: '5px 10px',
                  }}
                >
                  {delta.label.toUpperCase()}
                </span>
              ))}
            </div>
          )}
          <Hairline color={COLORS.border} style={{ marginBottom: 20 }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <span style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 2, color: COLORS.textFaint }}>LIVE DEMO</span>
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 20,
                  letterSpacing: 0.6,
                  color: COLORS.cyan,
                  border: `1px solid ${COLORS.cyan}55`,
                  backgroundColor: `${COLORS.cyan}0d`,
                  padding: '8px 16px',
                }}
              >
                {facts?.demo_url ?? 'jimishbhayani.github.io/docket-replay'}
              </span>
            </div>
            <span
              style={{
                fontFamily: FONT_SANS,
                fontSize: 30,
                fontWeight: 700,
                letterSpacing: -0.4,
                backgroundImage: `linear-gradient(90deg, ${COLORS.cyan}, ${COLORS.green} 60%, ${COLORS.amber})`,
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
              }}
            >
              #BuiltWithSavant
            </span>
          </div>
        </div>
      </AbsoluteFill>
      <Scanlines opacity={0.1} />
    </Backdrop>
  );
};

/* ------------------------------------------------------------------ */
/* One benchmark column                                                */
/* ------------------------------------------------------------------ */

function BenchmarkPanel({
  snapshot,
  color,
  subtitle,
  note,
  maxEvents,
  maxSightlines,
  maxContradictions,
  enter: enterProgress,
  frame,
  delay,
  variant,
  wide = false,
}: {
  snapshot: BenchmarkSnapshot;
  color: string;
  subtitle: string;
  note: string;
  maxEvents: number;
  maxSightlines: number;
  maxContradictions: number;
  enter: number;
  frame: number;
  delay: number;
  variant: 'rag' | 'savant';
  wide?: boolean;
}) {
  const rows = [
    { label: 'TIMELINE EVENTS', value: snapshot.events, max: maxEvents },
    { label: 'SIGHTLINES', value: snapshot.sightlines, max: maxSightlines },
    { label: 'CONTRADICTIONS', value: snapshot.contradictions, max: maxContradictions },
  ];
  return (
    <div
      style={{
        flex: wide ? '0 1 1100px' : 1,
        minWidth: 0,
        margin: wide ? '0 auto' : undefined,
        opacity: enterProgress,
        transform: `translateY(${(1 - enterProgress) * 24}px)`,
        border: `1px solid ${COLORS.border}`,
        borderTop: `3px solid ${color}`,
        background: 'linear-gradient(160deg, rgba(12,26,34,0.92), rgba(4,10,14,0.96) 62%)',
        boxShadow: '0 24px 60px rgba(0,0,0,0.4)',
        padding: '20px 24px 18px',
        minHeight: 420,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: FONT_MONO, fontSize: 17, fontWeight: 700, letterSpacing: 2.4, color }}>{snapshot.label.toUpperCase()}</span>
        <span style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1.2, color: COLORS.textFaint }}>
          {variant === 'rag' ? 'BASELINE' : 'THIS EXHIBIT'}
        </span>
      </div>
      <div style={{ fontFamily: FONT_MONO, fontSize: 11.5, letterSpacing: 1, color: COLORS.textDim, marginTop: 8 }}>{subtitle}</div>

      <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 16, flex: 1, justifyContent: 'space-evenly' }}>
        {rows.map((row, index) => {
          const grow = enter(frame, delay + index * 7, 20);
          const pct = Math.max(0, Math.min(1, row.value / Math.max(1, row.max))) * grow;
          return (
            <div key={row.label}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 7 }}>
                <span style={{ fontFamily: FONT_MONO, fontSize: 10.5, letterSpacing: 1.6, color: COLORS.textDim }}>{row.label}</span>
                <span style={{ fontFamily: FONT_MONO, fontSize: 27, fontWeight: 700, lineHeight: 1, color }}>{row.value}</span>
              </div>
              <div style={{ height: 8, backgroundColor: '#0b1a22', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pct * 100}%`, backgroundColor: color, boxShadow: `0 0 12px ${color}88` }} />
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: `1px solid ${COLORS.border}`, fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1.1, color: variant === 'rag' ? COLORS.amber : COLORS.green }}>
        {note.toUpperCase()}
      </div>
    </div>
  );
}

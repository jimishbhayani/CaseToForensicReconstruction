import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';
import type { ExhibitFacts, SceneGraph } from '../lib/types';
import { enter, exitFade } from '../lib/animate';
import { truncate } from '../lib/format';
import { Backdrop, Chip, Scanlines, StatusDot } from './ui';

/**
 * Card 3 · docket context. What the record is, how big it is, and why a case
 * like this one can only be settled by reconstructing the whole thing.
 */
export const DocketContextCard: React.FC<{
  scene: SceneGraph;
  facts?: ExhibitFacts | null;
  durationInFrames: number;
}> = ({ scene, facts, durationInFrames }) => {
  const frame = useCurrentFrame();
  const exit = exitFade(frame, durationInFrames, 12);

  const meta = scene.case_meta;
  const shortTitle = meta.title.split(' - ')[0] || meta.title;
  const docket = facts?.docket_id ?? meta.case_id.toUpperCase();
  const docs = facts?.corpus_documents ?? scene.stats.source_documents ?? 0;
  const titleSize = shortTitle.length > 55 ? 40 : 54;
  const place = meta.location?.split(',')[0] ?? 'LOCATION N/A';
  const legend =
    facts?.record_legend ?? ['PRIMARY DOCUMENTS', 'TELEMETRY / SENSOR LOGS', 'INTERVIEWS & TESTIMONY', 'OFFICIAL REPORTS'];
  const questions =
    facts?.context_questions ??
    (scene.contradictions.length > 0
      ? scene.contradictions.slice(0, 3).map((contradiction) => ({
          title: contradiction.topic.toUpperCase(),
          sources: contradiction.track_ids
            .map((id) => scene.narrative_tracks.find((track) => track.id === id)?.account_type.toUpperCase() ?? id.toUpperCase())
            .slice(0, 3),
          note: contradiction.description,
        }))
      : [
          {
            title: 'RECORD COHERENCE',
            sources: scene.narrative_tracks.slice(0, 3).map((track) => track.account_type.toUpperCase()),
            note: 'Every account replayed against the primary record.',
          },
        ]);

  const header = enter(frame, 4, 22);
  const leftPanel = enter(frame, 14, 26);
  const rightPanel = enter(frame, 24, 26);

  return (
    <Backdrop accent={COLORS.purple} gridSize={64}>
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
            <StatusDot color={COLORS.purple} pulse={0.3} />
            <span style={{ fontFamily: FONT_MONO, fontSize: 16, letterSpacing: 4, color: COLORS.text, fontWeight: 700 }}>
              DOCKET REPLAY
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 2, color: COLORS.textFaint }}>
              // DOCKET CONTEXT
            </span>
          </div>
          <Chip color={COLORS.purple} fill>
            Example docket
          </Chip>
        </div>

        {/* heading */}
        <div style={{ position: 'absolute', left: 120, right: 120, top: 132, opacity: header, transform: `translateY(${(1 - header) * 20}px)` }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 30 }}>
            <div>
              <span style={{ fontFamily: FONT_MONO, fontSize: 15, letterSpacing: 5, color: COLORS.purple }}>EXAMPLE DOCKET</span>
              <div style={{ fontFamily: FONT_SANS, fontSize: titleSize, fontWeight: 700, letterSpacing: -1.2, color: COLORS.white, marginTop: 16 }}>
                {shortTitle}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, paddingBottom: 8 }}>
              <Chip color={COLORS.cyan}>{docket}</Chip>
              <Chip color={COLORS.textDim}>{meta.accident_date ?? 'DATE N/A'}</Chip>
              <Chip color={COLORS.textDim}>{place}</Chip>
            </div>
          </div>
          <div style={{ fontFamily: FONT_SANS, fontSize: 19, lineHeight: 1.4, color: COLORS.textDim, marginTop: 14, maxWidth: 1620 }}>
            {facts?.case_summary ?? truncate(`${meta.location ?? 'LOCATION N/A'} · JURISDICTION ${meta.jurisdiction ?? 'N/A'}`, 160)}
          </div>
        </div>

        {/* primary record panel */}
        <div
          style={{
            position: 'absolute',
            left: 120,
            top: 334,
            width: 800,
            height: 612,
            opacity: leftPanel,
            transform: `translateY(${(1 - leftPanel) * 24}px)`,
            border: `1px solid ${COLORS.border}`,
            background: 'linear-gradient(160deg, rgba(12,26,34,0.9), rgba(4,10,14,0.96) 62%)',
            boxShadow: '0 24px 60px rgba(0,0,0,0.4)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <PanelHeader title="PRIMARY RECORD" right={`${docs} RAW FILES`} accent={COLORS.cyan} />
          <div style={{ flex: 1, padding: '22px 24px 18px', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <FileGrid docs={docs} frame={frame} />
            <div style={{ marginTop: 22, display: 'flex', flexWrap: 'wrap', gap: '10px 18px' }}>
              {legend.map((label, index) => ({ label, color: [COLORS.cyan, COLORS.purple, COLORS.amber, COLORS.green][index % 4] })).map((item) => (
                <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, backgroundColor: item.color }} />
                  <span style={{ fontFamily: FONT_MONO, fontSize: 10.5, letterSpacing: 1.1, color: COLORS.textDim }}>{item.label}</span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 16 }}>
              <span style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.2, color: COLORS.textFaint }}>
                FINAL PROBABLE-CAUSE REPORTS STRIPPED BEFORE INFERENCE
              </span>
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 11,
                  letterSpacing: 2,
                  color: COLORS.red,
                  border: `1px solid ${COLORS.red}77`,
                  padding: '3px 9px',
                }}
              >
                BLINDED INPUT
              </span>
            </div>
          </div>
        </div>

        {/* reconcile panel */}
        <div
          style={{
            position: 'absolute',
            left: 950,
            top: 334,
            width: 850,
            height: 612,
            opacity: rightPanel,
            transform: `translateY(${(1 - rightPanel) * 24}px)`,
            border: `1px solid ${COLORS.border}`,
            background: 'linear-gradient(160deg, rgba(12,26,34,0.9), rgba(4,10,14,0.96) 62%)',
            boxShadow: '0 24px 60px rgba(0,0,0,0.4)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <PanelHeader title="WHAT MUST RECONCILE" right="3 OPEN QUESTIONS" accent={COLORS.amber} />
          <div style={{ flex: 1, padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
            {questions.map((row, index) => {
              const rowColor = [COLORS.cyan, COLORS.amber, COLORS.purple][index % 3];
              const p = enter(frame, 40 + index * 10, 20);
              return (
                <div
                  key={row.title}
                  style={{
                    opacity: p,
                    transform: `translateX(${(1 - p) * 18}px)`,
                    border: `1px solid ${COLORS.border}`,
                    borderLeft: `3px solid ${rowColor}`,
                    backgroundColor: 'rgba(7,16,21,0.6)',
                    padding: '16px 18px',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, minWidth: 0, flex: 1 }}>
                      <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: rowColor, flex: 'none' }}>0{index + 1}</span>
                      <span style={{ fontFamily: FONT_SANS, fontSize: row.title.length > 32 ? 19 : 24, fontWeight: 700, letterSpacing: 0.2, color: COLORS.white, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {truncate(row.title, 58)}
                      </span>
                    </div>
                    <span
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: 10,
                        letterSpacing: 1.4,
                        color: COLORS.amber,
                        border: `1px solid ${COLORS.amber}66`,
                        padding: '2px 8px',
                        flex: 'none',
                      }}
                    >
                      Δ RECONCILE
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {row.sources.map((source) => (
                      <span
                        key={source}
                        style={{
                          fontFamily: FONT_MONO,
                          fontSize: 10,
                          letterSpacing: 1,
                          color: COLORS.textDim,
                          backgroundColor: 'rgba(255,255,255,0.035)',
                          border: `1px solid ${COLORS.border}`,
                          padding: '3px 8px',
                        }}
                      >
                        {source}
                      </span>
                    ))}
                  </div>
                  <div style={{ fontFamily: FONT_SANS, fontSize: 14.5, color: COLORS.textDim, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{truncate(row.note, 110)}</div>
                </div>
              );
            })}
            <div style={{ fontFamily: FONT_MONO, fontSize: 11, letterSpacing: 1.1, color: COLORS.textFaint, paddingTop: 2 }}>
              RECONCILED ONLY AGAINST THE FULL RECORD · EVERY CLAIM CITED
            </div>
          </div>
        </div>
      </AbsoluteFill>
      <Scanlines opacity={0.1} />
    </Backdrop>
  );
};

function PanelHeader({ title, right, accent }: { title: string; right: string; accent: string }) {
  return (
    <div
      style={{
        height: 52,
        flex: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        borderBottom: `1px solid ${COLORS.border}`,
        backgroundColor: 'rgba(7,16,21,0.7)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ width: 7, height: 7, backgroundColor: accent, boxShadow: `0 0 10px ${accent}` }} />
        <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 2.2, color: COLORS.text }}>{title}</span>
      </div>
      <span style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1.4, color: COLORS.textFaint }}>{right}</span>
    </div>
  );
}

/**
 * A dossier wall: one tile per document family, cascading in rows. The tile
 * colours cycle through the evidence families rather than encoding a count we
 * do not have.
 */
function FileGrid({ docs, frame }: { docs: number; frame: number }) {
  const colors = [COLORS.cyan, COLORS.purple, COLORS.amber, COLORS.green, COLORS.textFaint];
  const columns = 9;
  const rows = 7;
  const tiles = columns * rows;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 7 }}>
      {Array.from({ length: tiles }, (_, index) => {
        const color = colors[index % colors.length];
        const p = enter(frame, 22 + Math.floor(index / columns) * 5 + (index % columns) * 1.2, 14);
        const blinded = index % 6 === 2;
        return (
          <div
            key={index}
            style={{
              height: 54,
              opacity: p * (index < Math.min(tiles, Math.ceil(docs / 3)) ? 1 : 0.55),
              border: `1px solid ${COLORS.border}`,
              borderTop: `2px solid ${color}`,
              backgroundColor: 'rgba(9,20,26,0.9)',
              padding: '7px 7px 6px',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ height: 3, width: '58%', backgroundColor: `${color}77` }} />
            <div style={{ height: 3, width: '82%', backgroundColor: `${COLORS.textFaint}55` }} />
            <div style={{ height: 3, width: '70%', backgroundColor: `${COLORS.textFaint}44` }} />
            <div style={{ marginTop: 'auto', fontFamily: FONT_MONO, fontSize: 6.5, color: COLORS.textFaint, letterSpacing: 0.4 }}>
              {String(index + 1).padStart(3, '0')}
            </div>
            {blinded && (
              <div style={{ position: 'absolute', right: 4, top: 14, width: 26, height: 7, backgroundColor: `${COLORS.red}88` }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

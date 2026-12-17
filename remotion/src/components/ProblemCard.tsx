import type { ReactNode } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';
import type { SceneGraph } from '../lib/types';
import { enter, exitFade, rise } from '../lib/animate';
import { Backdrop, Chip, Scanlines, StatusDot } from './ui';

/**
 * Card 2 · the problem. Why whole-record reconstruction beats chunked
 * retrieval for high-stakes investigations.
 */
export const ProblemCard: React.FC<{
  scene?: SceneGraph | null;
  durationInFrames: number;
}> = ({ durationInFrames }) => {
  const frame = useCurrentFrame();
  const exit = exitFade(frame, durationInFrames, 12);

  const kicker = enter(frame, 3, 16);
  const headline = enter(frame, 8, 24);
  const body = enter(frame, 18, 22);
  const warn = enter(frame, 30, 20);
  const sectors = enter(frame, 42, 18);

  return (
    <Backdrop accent={COLORS.amber} gridSize={64}>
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
            <StatusDot color={COLORS.amber} pulse={0.35} />
            <span style={{ fontFamily: FONT_MONO, fontSize: 16, letterSpacing: 4, color: COLORS.text, fontWeight: 700 }}>
              DOCKET REPLAY
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 2, color: COLORS.textFaint }}>
              // THE PROBLEM
            </span>
          </div>
          <Chip color={COLORS.amber} fill>
            Why reconstruction
          </Chip>
        </div>

        {/* copy */}
        <div style={{ position: 'absolute', left: 120, top: 190, width: 700 }}>
          <div style={rise(kicker, 10)}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 15, letterSpacing: 5, color: COLORS.amber }}>
              THE PROBLEM
            </span>
          </div>
          <div
            style={{
              ...rise(headline, 26),
              marginTop: 26,
              fontFamily: FONT_SANS,
              fontSize: 60,
              fontWeight: 700,
              lineHeight: 1.06,
              letterSpacing: -1.8,
              color: COLORS.white,
              textWrap: 'balance',
            }}
          >
            Hundreds of sources.
            <br />
            One story to reconstruct.
          </div>
          <div
            style={{
              ...rise(body, 18),
              marginTop: 34,
              fontFamily: FONT_SANS,
              fontSize: 22,
              lineHeight: 1.5,
              color: COLORS.textDim,
            }}
          >
            Aviation, maritime, legal and insurance investigations rely on scene reconstructions —
            yet building them manually takes weeks and often gets fine details wrong.
          </div>
          <div
            style={{
              ...rise(warn, 16),
              marginTop: 26,
              borderLeft: `3px solid ${COLORS.red}`,
              padding: '4px 0 4px 20px',
              fontFamily: FONT_SANS,
              fontSize: 22,
              lineHeight: 1.45,
              color: COLORS.text,
            }}
          >
            Existing AI tools rely on chunked RAG, retrieving isolated fragments — and missing the contradictions that only appear{' '}
            <span style={{ color: COLORS.red, fontWeight: 700 }}>across documents</span>.
          </div>

          <div style={{ ...rise(sectors, 16), marginTop: 44, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {[
              { label: 'Aviation', color: COLORS.cyan },
              { label: 'Maritime', color: COLORS.green },
              { label: 'Legal', color: COLORS.purple },
              { label: 'Insurance', color: COLORS.amber },
            ].map((sector) => (
              <Chip key={sector.label} color={sector.color} style={{ padding: '7px 12px', fontSize: 13 }}>
                {sector.label}
              </Chip>
            ))}
          </div>

          <div
            style={{
              ...rise(enter(frame, 54, 18), 12),
              marginTop: 52,
              fontFamily: FONT_MONO,
              fontSize: 13,
              letterSpacing: 1.2,
              color: COLORS.textFaint,
            }}
          >
            THE CONTRADICTION IS RARELY INSIDE ONE CHUNK.
          </div>
        </div>

        {/* illustration */}
        <div style={{ position: 'absolute', left: 880, top: 176, width: 920, height: 820, display: 'flex', gap: 20 }}>
          <IllustrationPanel
            title="CHUNKED RAG"
            right="TOP-K FRAGMENTS"
            accent={COLORS.amber}
            enter={enter(frame, 14, 24)}
          >
            <RagIllustration frame={frame} />
          </IllustrationPanel>
          <IllustrationPanel
            title="SINGLE-PASS GRAPH"
            right="WHOLE RECORD"
            accent={COLORS.cyan}
            enter={enter(frame, 28, 24)}
          >
            <GraphIllustration frame={frame} />
          </IllustrationPanel>
        </div>
      </AbsoluteFill>
      <Scanlines opacity={0.1} />
    </Backdrop>
  );
};

/* ------------------------------------------------------------------ */
/* Glass panel chrome                                                  */
/* ------------------------------------------------------------------ */

function IllustrationPanel({
  title,
  right,
  accent,
  enter: enterProgress,
  children,
}: {
  title: string;
  right: string;
  accent: string;
  enter: number;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        height: '100%',
        opacity: enterProgress,
        transform: `translateY(${(1 - enterProgress) * 26}px)`,
        border: `1px solid ${COLORS.border}`,
        background: 'linear-gradient(160deg, rgba(12,26,34,0.92), rgba(4,10,14,0.96) 62%)',
        boxShadow: `inset 0 1px 0 ${accent}22, 0 24px 60px rgba(0,0,0,0.4)`,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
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
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* RAG illustration                                                    */
/* ------------------------------------------------------------------ */

function RagIllustration({ frame }: { frame: number }) {
  const sources = [
    { label: 'PDF', x: 24 },
    { label: 'FDR', x: 150 },
    { label: 'WIT', x: 276 },
  ];
  const chunks = Array.from({ length: 12 }, (_, index) => ({
    index,
    retrieved: [2, 5, 9].includes(index),
  }));

  return (
    <svg width="100%" height="100%" viewBox="0 0 420 720" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="ragFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={COLORS.amber} stopOpacity={0.16} />
          <stop offset="100%" stopColor={COLORS.amber} stopOpacity={0} />
        </linearGradient>
      </defs>

      {/* source documents */}
      {sources.map((source, index) => {
        const p = enter(frame, 16 + index * 5, 18);
        return (
          <g key={source.label} opacity={p} transform={`translate(${source.x} ${20 + index * 6})`}>
            <rect width={118} height={96} fill="rgba(9,20,26,0.95)" stroke={COLORS.border} strokeWidth={1} />
            <rect x={10} y={10} width={98} height={8} fill={`${COLORS.cyan}44`} />
            {[0, 1, 2, 3, 4].map((line) => (
              <rect key={line} x={10} y={28 + line * 11} width={line === 4 ? 54 : 90} height={4} fill={`${COLORS.textFaint}66`} />
            ))}
            <text x={10} y={88} fontFamily={FONT_MONO} fontSize={10} fill={COLORS.textDim} letterSpacing="0.12em">
              {source.label}
            </text>
          </g>
        );
      })}

      {/* cut lines */}
      <g stroke={`${COLORS.red}88`} strokeWidth={1} strokeDasharray="4 4">
        <line x1={8} y1={146} x2={412} y2={146} />
        <line x1={8} y1={154} x2={412} y2={154} />
      </g>
      <text x={210} y={140} textAnchor="middle" fontFamily={FONT_MONO} fontSize={9.5} fill={COLORS.red} letterSpacing="0.18em">
        CHUNKED · EMBEDDED · INDEXED
      </text>

      {/* chunks */}
      {chunks.map((chunk) => {
        const column = chunk.index % 3;
        const row = Math.floor(chunk.index / 3);
        const x = 16 + column * 132;
        const y = 178 + row * 58;
        const p = enter(frame, 30 + chunk.index * 3, 14);
        return (
          <g key={chunk.index} opacity={p * (chunk.retrieved ? 1 : 0.42)}>
            <rect
              x={x}
              y={y}
              width={118}
              height={44}
              fill={chunk.retrieved ? `${COLORS.amber}18` : 'rgba(8,17,22,0.9)'}
              stroke={chunk.retrieved ? COLORS.amber : COLORS.border}
              strokeWidth={chunk.retrieved ? 1.4 : 1}
            />
            <rect x={x + 8} y={y + 9} width={64} height={4} fill={chunk.retrieved ? `${COLORS.amber}aa` : `${COLORS.textFaint}66`} />
            <rect x={x + 8} y={y + 19} width={92} height={4} fill={`${COLORS.textFaint}44`} />
            <rect x={x + 8} y={y + 29} width={48} height={4} fill={`${COLORS.textFaint}44`} />
            <text x={x + 110} y={y + 38} textAnchor="end" fontFamily={FONT_MONO} fontSize={8} fill={chunk.retrieved ? COLORS.amber : COLORS.textFaint}>
              {chunk.retrieved ? 'HIT' : `C${chunk.index + 1}`}
            </text>
          </g>
        );
      })}

      {/* top-k box */}
      <g opacity={enter(frame, 66, 18)}>
        <rect x={64} y={428} width={292} height={92} fill="rgba(7,16,21,0.95)" stroke={COLORS.amber} strokeWidth={1.3} />
        <text x={80} y={450} fontFamily={FONT_MONO} fontSize={10} fill={COLORS.amber} letterSpacing="0.16em">
          TOP-K CONTEXT · 64K WINDOW
        </text>
        {[0, 1, 2].map((index) => (
          <g key={index}>
            <rect x={80} y={462 + index * 16} width={192} height={10} fill={`${COLORS.amber}30`} />
            <rect x={80} y={462 + index * 16} width={[148, 96, 170][index]} height={10} fill={`${COLORS.amber}66`} />
          </g>
        ))}
        <text x={340} y={468} textAnchor="end" fontFamily={FONT_MONO} fontSize={22} fill={COLORS.amber} fontWeight={700}>
          3
        </text>
        <text x={340} y={484} textAnchor="end" fontFamily={FONT_MONO} fontSize={8} fill={COLORS.textFaint}>
          OF 12
        </text>
      </g>

      {/* missed contradiction */}
      <g opacity={enter(frame, 78, 20)}>
        <rect x={24} y={560} width={372} height={128} fill="rgba(31,7,11,0.55)" stroke={`${COLORS.red}88`} strokeWidth={1.2} strokeDasharray="6 4" />
        <text x={40} y={584} fontFamily={FONT_MONO} fontSize={9.5} fill={COLORS.red} letterSpacing="0.18em">
          CROSS-DOCUMENT LINK
        </text>
        <g>
          <rect x={40} y={600} width={118} height={52} fill="rgba(9,20,26,0.95)" stroke={COLORS.border} />
          <text x={50} y={618} fontFamily={FONT_MONO} fontSize={8.5} fill={COLORS.textDim}>ACCOUNT A</text>
          <text x={50} y={636} fontFamily={FONT_MONO} fontSize={12} fill={COLORS.text}>CLAIM ?</text>
        </g>
        <g>
          <rect x={262} y={600} width={118} height={52} fill="rgba(9,20,26,0.95)" stroke={COLORS.border} />
          <text x={272} y={618} fontFamily={FONT_MONO} fontSize={8.5} fill={COLORS.textDim}>RECORD B</text>
          <text x={272} y={636} fontFamily={FONT_MONO} fontSize={12} fill={COLORS.text}>MEASURE ?</text>
        </g>
        <line x1={158} y1={626} x2={262} y2={626} stroke={COLORS.red} strokeWidth={1.4} strokeDasharray="5 5" />
        <g transform="translate(210 626)">
          <circle r={16} fill="rgba(31,7,11,0.95)" stroke={COLORS.red} strokeWidth={1.4} />
          <text textAnchor="middle" y={6} fontFamily={FONT_MONO} fontSize={18} fill={COLORS.red}>×</text>
        </g>
        <text x={210} y={674} textAnchor="middle" fontFamily={FONT_MONO} fontSize={9} fill={COLORS.red} letterSpacing="0.14em">
          NEVER CO-RETRIEVED
        </text>
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Single-pass graph illustration                                      */
/* ------------------------------------------------------------------ */

function GraphIllustration({ frame }: { frame: number }) {
  const draw = enter(frame, 40, 34);
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.16);
  const edges: Array<[number, number, number, number, string]> = [
    [210, 330, 100, 470, COLORS.cyan],
    [210, 330, 320, 470, COLORS.cyan],
    [210, 330, 210, 500, COLORS.cyan],
    [100, 470, 210, 570, COLORS.amber],
    [320, 470, 210, 570, COLORS.amber],
    [100, 470, 320, 470, COLORS.red],
  ];

  return (
    <svg width="100%" height="100%" viewBox="0 0 420 720" style={{ display: 'block' }}>
      <defs>
        <radialGradient id="graphGlow" cx="50%" cy="42%" r="55%">
          <stop offset="0%" stopColor={COLORS.cyan} stopOpacity={0.16} />
          <stop offset="100%" stopColor={COLORS.cyan} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={210} cy={400} r={300} fill="url(#graphGlow)" />

      {/* document stack */}
      {[0, 1, 2, 3].map((index) => {
        const p = enter(frame, 18 + index * 4, 16);
        return (
          <g key={index} opacity={p} transform={`translate(${56 + index * 6} ${28 - index * 8}) rotate(${-3 + index * 2} 150 60)`}>
            <rect width={300} height={94} fill="rgba(9,20,26,0.95)" stroke={COLORS.border} />
            <rect x={12} y={12} width={120} height={7} fill={`${COLORS.cyan}55`} />
            {[0, 1, 2, 3].map((line) => (
              <rect key={line} x={12} y={28 + line * 11} width={line === 3 ? 130 : 260} height={4} fill={`${COLORS.textFaint}55`} />
            ))}
          </g>
        );
      })}
      <text x={210} y={148} textAnchor="middle" fontFamily={FONT_MONO} fontSize={10} fill={COLORS.cyan} letterSpacing="0.18em">
        112 FILES · BLINDED RECORD
      </text>

      {/* single-pass lens */}
      <g opacity={enter(frame, 32, 20)}>
        <line x1={210} y1={160} x2={210} y2={214} stroke={COLORS.cyan} strokeWidth={1.4} strokeDasharray="5 4" />
        <ellipse cx={210} cy={264} rx={104} ry={50} fill="rgba(7,28,36,0.9)" stroke={COLORS.cyan} strokeWidth={1.6} />
        <ellipse cx={210} cy={264} rx={82} ry={36} fill="none" stroke={`${COLORS.cyan}55`} strokeWidth={1} strokeDasharray="3 5" />
        <text x={210} y={258} textAnchor="middle" fontFamily={FONT_MONO} fontSize={20} fontWeight={700} fill={COLORS.cyan}>
          4M
        </text>
        <text x={210} y={276} textAnchor="middle" fontFamily={FONT_MONO} fontSize={9} fill={COLORS.textDim} letterSpacing="0.2em">
          SINGLE PASS
        </text>
        <line x1={210} y1={314} x2={210} y2={344} stroke={COLORS.cyan} strokeWidth={1.4} strokeDasharray="5 4" />
      </g>

      {/* graph edges */}
      {edges.map(([x1, y1, x2, y2, color], index) => {
        const length = Math.hypot(x2 - x1, y2 - y1);
        const p = Math.max(0, Math.min(1, draw * 1.4 - index * 0.08));
        return (
          <line
            key={index}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={color}
            strokeWidth={color === COLORS.red ? 1.8 : 1.2}
            strokeDasharray={length}
            strokeDashoffset={length * (1 - p)}
            opacity={0.75}
          />
        );
      })}

      {/* graph nodes */}
      <GraphNode x={210} y={330} label="EVIDENCE GRAPH" sub="1 PASS" color={COLORS.cyan} progress={enter(frame, 34, 18)} solid />
      <GraphNode x={100} y={470} label="TRACK A" sub="CREW" color={COLORS.amber} progress={enter(frame, 52, 16)} />
      <GraphNode x={320} y={470} label="TRACK B" sub="FDR" color={COLORS.purple} progress={enter(frame, 56, 16)} />
      <GraphNode x={100} y={570} label="TIMELINE" sub="20 EVENTS" color={COLORS.green} progress={enter(frame, 60, 16)} />
      <GraphNode x={320} y={570} label="SIGHTLINE" sub="1 RAY" color={COLORS.cyan} progress={enter(frame, 64, 16)} />

      {/* contradiction node on the A↔B edge */}
      <g opacity={enter(frame, 68, 18)}>
        <rect x={158} y={448} width={104} height={44} rx={22} fill="rgba(31,7,11,0.95)" stroke={COLORS.red} strokeWidth={1.6} />
        <rect x={150} y={440} width={120} height={60} rx={30} fill="none" stroke={COLORS.red} strokeWidth={1} opacity={0.28 + pulse * 0.22} />
        <text x={210} y={467} textAnchor="middle" fontFamily={FONT_MONO} fontSize={14} fontWeight={700} fill={COLORS.red}>
          6
        </text>
        <text x={210} y={482} textAnchor="middle" fontFamily={FONT_MONO} fontSize={8} fill={COLORS.red} letterSpacing="0.1em">
          CONFLICTS
        </text>
      </g>

      <text x={210} y={648} textAnchor="middle" fontFamily={FONT_MONO} fontSize={10} fill={COLORS.green} letterSpacing="0.16em">
        EVERY LINK KEPT IN CONTEXT
      </text>
      <text x={210} y={668} textAnchor="middle" fontFamily={FONT_MONO} fontSize={8.5} fill={COLORS.textFaint} letterSpacing="0.12em">
        0 CHUNKING · 0 RETRIEVAL GAP
      </text>
    </svg>
  );
}

function GraphNode({
  x,
  y,
  label,
  sub,
  color,
  progress,
  solid = false,
}: {
  x: number;
  y: number;
  label: string;
  sub: string;
  color: string;
  progress: number;
  solid?: boolean;
}) {
  const w = solid ? 168 : 116;
  const h = solid ? 54 : 44;
  return (
    <g opacity={progress} transform={`translate(${x} ${y}) scale(${0.94 + progress * 0.06})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={solid ? 4 : 22} fill="rgba(7,16,21,0.96)" stroke={color} strokeWidth={solid ? 1.6 : 1.2} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={solid ? 4 : 22} fill={color} opacity={0.06} />
      <text textAnchor="middle" y={solid ? -2 : -1} fontFamily={FONT_MONO} fontSize={solid ? 12 : 10.5} fontWeight={700} fill={color}>
        {label}
      </text>
      <text textAnchor="middle" y={solid ? 16 : 13} fontFamily={FONT_MONO} fontSize={7.5} fill={COLORS.textDim} letterSpacing="0.12em">
        {sub}
      </text>
    </g>
  );
}

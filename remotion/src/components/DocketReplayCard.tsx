import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';
import type { SceneGraph } from '../lib/types';
import { enter, exitFade, rise } from '../lib/animate';
import { Backdrop, Chip, Hairline, Scanlines, StatusDot } from './ui';

/**
 * Card 1 · brand opener. A cockpit-glass radar scope sweeps over a stack of
 * blinded dossier files while the Docket Replay wordmark locks in.
 */
export const DocketReplayCard: React.FC<{
  scene?: SceneGraph | null;
  durationInFrames: number;
}> = ({ scene, durationInFrames }) => {
  const frame = useCurrentFrame();
  const exit = exitFade(frame, durationInFrames, 10);

  const kicker = enter(frame, 3, 16);
  const wordmark = enter(frame, 8, 26);
  const tagline = enter(frame, 22, 22);
  const hashtag = enter(frame, 36, 20);
  const scope = enter(frame, 6, 30);
  const bottom = enter(frame, 44, 18);

  return (
    <Backdrop accent={COLORS.cyan} gridSize={64}>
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
            <span style={{ fontFamily: FONT_MONO, fontSize: 16, letterSpacing: 4, color: COLORS.text, fontWeight: 700 }}>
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

        {/* wordmark block */}
        <div style={{ position: 'absolute', left: 120, top: 292, width: 980 }}>
          <div style={rise(kicker, 12)}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 15, letterSpacing: 5, color: COLORS.cyan }}>
              SINGLE-PASS FORENSIC RECONSTRUCTION
            </span>
          </div>

          <div style={{ ...rise(wordmark, 30), marginTop: 26 }}>
            <div style={{ fontFamily: FONT_SANS, fontSize: 132, fontWeight: 800, letterSpacing: -5, lineHeight: 0.92, color: COLORS.white }}>
              DOCKET
            </div>
            <div
              style={{
                fontFamily: FONT_SANS,
                fontSize: 132,
                fontWeight: 800,
                letterSpacing: -5,
                lineHeight: 0.92,
                color: COLORS.cyan,
                display: 'flex',
                alignItems: 'center',
                gap: 26,
              }}
            >
              REPLAY
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 18,
                  letterSpacing: 3,
                  color: COLORS.textFaint,
                  border: `1px solid ${COLORS.border}`,
                  padding: '6px 12px',
                  transform: 'translateY(12px)',
                }}
              >
                EXHIBIT ENGINE
              </span>
            </div>
          </div>

          <div
            style={{
              ...rise(tagline, 20),
              marginTop: 34,
              maxWidth: 840,
            }}
          >
            <div style={{ fontFamily: FONT_SANS, fontSize: 32, fontWeight: 600, lineHeight: 1.3, color: COLORS.white }}>
              Turn entire investigation dockets into verified scene reconstructions.
            </div>
            <div style={{ fontFamily: FONT_SANS, fontSize: 20, lineHeight: 1.45, color: COLORS.textDim, marginTop: 14 }}>
              Reads full accident PDFs, black-box telemetry, and hearings in one pass to build interactive timelines, expose contradictions, and verify every quote.
            </div>
          </div>

          <div style={{ ...rise(hashtag, 16), marginTop: 40, display: 'flex', alignItems: 'center', gap: 18 }}>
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
            <span style={{ fontFamily: FONT_MONO, fontSize: 12, letterSpacing: 2, color: COLORS.textFaint }}>
              SUBQ SAVANT · 4M CONTEXT · 0 RAG
            </span>
          </div>
        </div>

        {/* radar + dossier motif */}
        <div
          style={{
            position: 'absolute',
            right: 108,
            top: 214,
            width: 640,
            height: 640,
            opacity: scope,
            transform: `scale(${0.94 + scope * 0.06})`,
          }}
        >
          <DossierStack frame={frame} />
          <RadarScope frame={frame} size={640} />
        </div>

        {/* bottom strip */}
        <div style={{ position: 'absolute', left: 120, right: 120, bottom: 52, opacity: bottom }}>
          <Hairline color={COLORS.border} style={{ marginBottom: 18 }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 1.4, color: COLORS.textDim }}>
              {scene?.case_meta.case_id ? `CASE ${scene.case_meta.case_id.toUpperCase()} · ` : ''}BLINDED PRIMARY-SOURCE DOCKET · SINGLE REQUEST
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 13, letterSpacing: 1.4, color: COLORS.textDim }}>
              DOCKET REPLAY · FORENSIC EXHIBIT
            </span>
          </div>
        </div>
      </AbsoluteFill>
      <Scanlines opacity={0.1} />
    </Backdrop>
  );
};

/* ------------------------------------------------------------------ */
/* Motif: dossier stack                                                */
/* ------------------------------------------------------------------ */

function DossierStack({ frame }: { frame: number }) {
  const cards = [
    { rotate: -9, x: -16, y: 22, delay: 10, label: 'DCA09MA026 · FDR 10B', tag: '1 Hz TELEMETRY' },
    { rotate: 5, x: 48, y: -10, delay: 16, label: 'DCA09MA026 · ATC 3A', tag: 'RADAR / VOICE' },
    { rotate: -2, x: 14, y: 6, delay: 22, label: 'DCA09MA026 · HUM 2B', tag: 'CREW INTERVIEWS' },
  ];
  return (
    <>
      {cards.map((card, index) => {
        const p = enter(frame, card.delay, 22);
        return (
          <div
            key={index}
            style={{
              position: 'absolute',
              left: 36 + card.x,
              top: 118 + card.y,
              width: 330,
              height: 212,
              transform: `rotate(${card.rotate}deg) scale(${0.96 + p * 0.04})`,
              opacity: p * 0.92,
              backgroundColor: 'rgba(7,16,21,0.94)',
              border: `1px solid ${COLORS.border}`,
              boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
              padding: '14px 16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontFamily: FONT_MONO, fontSize: 10, letterSpacing: 1.4, color: COLORS.cyan }}>
                {card.label}
              </span>
              <span style={{ fontFamily: FONT_MONO, fontSize: 8, letterSpacing: 1, color: COLORS.textFaint }}>
                {card.tag}
              </span>
            </div>
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 7 }}>
              {[98, 84, 92, 66, 88, 74].map((width, line) => (
                <div
                  key={line}
                  style={{
                    height: 5,
                    width: `${width}%`,
                    backgroundColor: line === 2 || line === 4 ? `${COLORS.red}66` : `${COLORS.textFaint}55`,
                  }}
                />
              ))}
            </div>
            <div style={{ position: 'absolute', right: 14, bottom: 12, fontFamily: FONT_MONO, fontSize: 9, letterSpacing: 1, color: COLORS.red, border: `1px solid ${COLORS.red}55`, padding: '2px 6px' }}>
              BLINDED
            </div>
          </div>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Motif: radar scope                                                  */
/* ------------------------------------------------------------------ */

function RadarScope({ frame, size }: { frame: number; size: number }) {
  const r = size / 2;
  const sweep = (frame * 2.1) % 360;
  const blips = [
    { angle: 32, radius: 0.42, label: 'FDR', color: COLORS.cyan },
    { angle: 118, radius: 0.66, label: 'ATC', color: COLORS.purple },
    { angle: 205, radius: 0.3, label: 'CVR', color: COLORS.amber },
    { angle: 286, radius: 0.78, label: 'WIT', color: COLORS.green },
    { angle: 156, radius: 0.88, label: 'US1549', color: COLORS.red },
  ];
  const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

  return (
    <svg width={size} height={size} viewBox={`-${r} -${r} ${size} ${size}`} style={{ position: 'absolute', inset: 0 }}>
      <defs>
        <radialGradient id="scopeGlass" cx="50%" cy="45%" r="62%">
          <stop offset="0%" stopColor="#0a212b" stopOpacity={0.9} />
          <stop offset="68%" stopColor="#04131a" stopOpacity={0.92} />
          <stop offset="100%" stopColor="#02090d" stopOpacity={0.96} />
        </radialGradient>
        <linearGradient id="scopeRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={COLORS.cyan} stopOpacity={0.65} />
          <stop offset="55%" stopColor={COLORS.borderBright} stopOpacity={0.35} />
          <stop offset="100%" stopColor={COLORS.cyan} stopOpacity={0.5} />
        </linearGradient>
      </defs>

      {/* glass disc */}
      <circle r={r * 0.94} fill="url(#scopeGlass)" stroke="url(#scopeRim)" strokeWidth={2} />
      <circle r={r * 0.9} fill="none" stroke={`${COLORS.cyan}22`} strokeWidth={1} />

      {/* range rings */}
      {[0.2, 0.4, 0.6, 0.8].map((fraction) => (
        <circle key={fraction} r={r * 0.9 * fraction} fill="none" stroke={`${COLORS.cyan}26`} strokeWidth={1} strokeDasharray="3 7" />
      ))}

      {/* crosshair */}
      <line x1={-r * 0.88} y1={0} x2={r * 0.88} y2={0} stroke={`${COLORS.cyan}26`} strokeWidth={1} />
      <line x1={0} y1={-r * 0.88} x2={0} y2={r * 0.88} stroke={`${COLORS.cyan}26`} strokeWidth={1} />

      {/* bearing ticks */}
      {Array.from({ length: 72 }, (_, index) => {
        const angle = (index * 5 * Math.PI) / 180;
        const major = index % 6 === 0;
        const inner = r * (major ? 0.83 : 0.865);
        return (
          <line
            key={index}
            x1={Math.sin(angle) * inner}
            y1={-Math.cos(angle) * inner}
            x2={Math.sin(angle) * r * 0.9}
            y2={-Math.cos(angle) * r * 0.9}
            stroke={major ? `${COLORS.cyan}66` : `${COLORS.cyan}30`}
            strokeWidth={major ? 1.4 : 0.8}
          />
        );
      })}

      {/* sweep trail */}
      {Array.from({ length: 46 }, (_, index) => {
        const a0 = ((sweep - index * 1.6 - 1.6) * Math.PI) / 180;
        const a1 = ((sweep - index * 1.6) * Math.PI) / 180;
        const radius = r * 0.88;
        const opacity = Math.max(0, 0.16 * (1 - index / 46));
        return (
          <path
            key={index}
            d={`M 0 0 L ${Math.sin(a0) * radius} ${-Math.cos(a0) * radius} A ${radius} ${radius} 0 0 1 ${Math.sin(a1) * radius} ${-Math.cos(a1) * radius} Z`}
            fill={COLORS.cyan}
            opacity={opacity}
          />
        );
      })}
      <line
        x1={0}
        y1={0}
        x2={Math.sin((sweep * Math.PI) / 180) * r * 0.88}
        y2={-Math.cos((sweep * Math.PI) / 180) * r * 0.88}
        stroke={COLORS.cyan}
        strokeWidth={1.8}
        opacity={0.75}
      />

      {/* blips */}
      {blips.map((blip, index) => {
        const angle = (blip.angle * Math.PI) / 180;
        const x = Math.sin(angle) * r * 0.9 * blip.radius;
        const y = -Math.cos(angle) * r * 0.9 * blip.radius;
        const freshness = Math.max(0, 1 - angDiff(sweep, blip.angle) / 90);
        const opacity = 0.25 + freshness * 0.75;
        return (
          <g key={index} opacity={opacity}>
            <circle cx={x} cy={y} r={r * 0.012 + freshness * r * 0.012} fill={blip.color} />
            <circle cx={x} cy={y} r={r * 0.032 + freshness * r * 0.018} fill="none" stroke={blip.color} strokeWidth={1} opacity={0.5} />
            <text x={x + r * 0.045} y={y + r * 0.008} fontSize={r * 0.038} fill={blip.color} fontFamily={FONT_MONO} letterSpacing="0.1em">
              {blip.label}
            </text>
          </g>
        );
      })}

      {/* own-ship glyph */}
      <g transform={`rotate(${sweep * 0.2})`}>
        <path d={`M 0 ${-r * 0.045} L ${r * 0.022} ${r * 0.02} L 0 ${r * 0.008} L ${-r * 0.022} ${r * 0.02} Z`} fill={COLORS.white} opacity={0.9} />
      </g>
      <circle r={r * 0.008} fill={COLORS.cyan} />

      {/* scope annotations */}
      <text x={-r * 0.86} y={-r * 0.83} fontSize={14} fill={COLORS.textDim} fontFamily={FONT_MONO} letterSpacing="0.16em">
        SCOPE 04 · HUDSON SECTOR
      </text>
      <text x={-r * 0.86} y={r * 0.86} fontSize={12} fill={COLORS.textFaint} fontFamily={FONT_MONO} letterSpacing="0.12em">
        RANGE 40 NM · GAIN AUTO
      </text>
      <text x={r * 0.86} y={r * 0.86} textAnchor="end" fontSize={12} fill={COLORS.cyan} fontFamily={FONT_MONO} letterSpacing="0.12em">
        {`SWEEP ${Math.round(sweep).toString().padStart(3, '0')}°`}
      </text>
    </svg>
  );
}

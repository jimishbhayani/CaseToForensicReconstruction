import { AbsoluteFill, Sequence } from 'remotion';
import type { CaseExhibitProps } from './lib/types';
import { resolveExhibitFacts } from './lib/exhibitFacts';
import { COLORS, FONT_MONO, FONT_SANS } from './theme';
import { DocketReplayCard } from './components/DocketReplayCard';
import { ProblemCard } from './components/ProblemCard';
import { DocketContextCard } from './components/DocketContextCard';
import { Reconstruction } from './components/Reconstruction';
import { AuditSummary } from './components/AuditSummary';
import { WhyFourMCard } from './components/WhyFourMCard';

/**
 * Six-card, 111-second exhibit @ 30 fps (3330 frames):
 *
 *   0-390    · 01 Docket Replay brand (13s)
 *   390-870  · 02 The problem (16s)
 *   870-1440 · 03 Docket context (19s)
 *   1440-2310· 04 Forensic reconstruction (29s)
 *   2310-2790· 05 Audit summary (16s)
 *   2790-3330· 06 Why 4M context (18s)
 */
export const CARD1_FRAMES = 390;
export const CARD2_FRAMES = 480;
export const CARD3_FRAMES = 570;
export const RECON_FRAMES = 870;
export const SUMMARY_FRAMES = 480;
export const WHY_FRAMES = 540;
export const TOTAL_FRAMES =
  CARD1_FRAMES + CARD2_FRAMES + CARD3_FRAMES + RECON_FRAMES + SUMMARY_FRAMES + WHY_FRAMES; // 3330 @ 30fps = 111s

export const CARD_STARTS_FRAMES = {
  docketReplay: 0,
  problem: CARD1_FRAMES,
  docketContext: CARD1_FRAMES + CARD2_FRAMES,
  reconstruction: CARD1_FRAMES + CARD2_FRAMES + CARD3_FRAMES,
  auditSummary: CARD1_FRAMES + CARD2_FRAMES + CARD3_FRAMES + RECON_FRAMES,
  whyFourM: CARD1_FRAMES + CARD2_FRAMES + CARD3_FRAMES + RECON_FRAMES + SUMMARY_FRAMES,
} as const;

const EmptyState: React.FC = () => (
  <AbsoluteFill
    style={{
      backgroundColor: COLORS.bg,
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: FONT_SANS,
      color: COLORS.textDim,
    }}
  >
    <div style={{ border: `1px solid ${COLORS.border}`, padding: '44px 56px', maxWidth: 900, textAlign: 'center' }}>
      <div style={{ fontFamily: FONT_MONO, fontSize: 18, letterSpacing: 4, color: COLORS.cyan }}>CASE EXHIBIT</div>
      <div style={{ fontSize: 30, color: COLORS.text, marginTop: 16 }}>No scene graph loaded</div>
      <div style={{ fontFamily: FONT_MONO, fontSize: 14, lineHeight: 1.7, marginTop: 14 }}>
        Render this composition with a SceneGraph:
        <br />
        node scripts/render_case.mjs --scene ../examples/flight1549.scene.json --out ../out/flight1549.mp4
      </div>
    </div>
  </AbsoluteFill>
);

export const CaseExhibit: React.FC<CaseExhibitProps> = ({ scene, verify = null, facts = null }) => {
  if (!scene) return <EmptyState />;
  const resolvedFacts = resolveExhibitFacts(scene, facts);

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
      <Sequence durationInFrames={CARD1_FRAMES} name="01 · Docket Replay">
        <DocketReplayCard scene={scene} durationInFrames={CARD1_FRAMES} />
      </Sequence>
      <Sequence from={CARD_STARTS_FRAMES.problem} durationInFrames={CARD2_FRAMES} name="02 · The problem">
        <ProblemCard scene={scene} durationInFrames={CARD2_FRAMES} />
      </Sequence>
      <Sequence from={CARD_STARTS_FRAMES.docketContext} durationInFrames={CARD3_FRAMES} name="03 · Docket context">
        <DocketContextCard scene={scene} facts={resolvedFacts} durationInFrames={CARD3_FRAMES} />
      </Sequence>
      <Sequence from={CARD_STARTS_FRAMES.reconstruction} durationInFrames={RECON_FRAMES} name="04 · Reconstruction">
        <Reconstruction scene={scene} verify={verify} durationInFrames={RECON_FRAMES} />
      </Sequence>
      <Sequence from={CARD_STARTS_FRAMES.auditSummary} durationInFrames={SUMMARY_FRAMES} name="05 · Audit summary">
        <AuditSummary scene={scene} verify={verify} facts={resolvedFacts} durationInFrames={SUMMARY_FRAMES} />
      </Sequence>
      <Sequence from={CARD_STARTS_FRAMES.whyFourM} durationInFrames={WHY_FRAMES} name="06 · Why 4M context">
        <WhyFourMCard scene={scene} facts={resolvedFacts} durationInFrames={WHY_FRAMES} />
      </Sequence>
    </AbsoluteFill>
  );
};

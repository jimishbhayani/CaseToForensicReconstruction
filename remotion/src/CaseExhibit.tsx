import { AbsoluteFill, Sequence } from 'remotion';
import type { CaseExhibitProps } from './lib/types';
import { COLORS, FONT_MONO, FONT_SANS } from './theme';
import { TitleCard } from './components/TitleCard';
import { Reconstruction } from './components/Reconstruction';
import { AuditSummary } from './components/AuditSummary';

/** 0-4s title · 4-33s reconstruction · 33-38s audit summary. */
export const TITLE_FRAMES = 120;
export const RECON_FRAMES = 870;
export const SUMMARY_FRAMES = 150;
export const TOTAL_FRAMES = TITLE_FRAMES + RECON_FRAMES + SUMMARY_FRAMES; // 1140 @ 30fps = 38s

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

export const CaseExhibit: React.FC<CaseExhibitProps> = ({ scene, verify = null }) => {
  if (!scene) return <EmptyState />;

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
      <Sequence durationInFrames={TITLE_FRAMES} name="01 · Case title">
        <TitleCard scene={scene} verify={verify} durationInFrames={TITLE_FRAMES} />
      </Sequence>
      <Sequence from={TITLE_FRAMES} durationInFrames={RECON_FRAMES} name="02 · Reconstruction">
        <Reconstruction scene={scene} verify={verify} durationInFrames={RECON_FRAMES} />
      </Sequence>
      <Sequence from={TITLE_FRAMES + RECON_FRAMES} durationInFrames={SUMMARY_FRAMES} name="03 · Audit summary">
        <AuditSummary scene={scene} verify={verify} durationInFrames={SUMMARY_FRAMES} />
      </Sequence>
    </AbsoluteFill>
  );
};

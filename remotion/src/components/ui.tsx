import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill } from 'remotion';
import { COLORS, FONT_MONO, FONT_SANS } from '../theme';

/* ------------------------------------------------------------------ */
/* Backdrop                                                            */
/* ------------------------------------------------------------------ */

export const Backdrop: React.FC<{
  accent?: string;
  gridSize?: number;
  children?: ReactNode;
  style?: CSSProperties;
}> = ({ accent = COLORS.cyan, gridSize = 64, children, style }) => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: COLORS.bg,
        backgroundImage: [
          `radial-gradient(ellipse 72% 58% at 16% 8%, ${accent}12, transparent 62%)`,
          `radial-gradient(ellipse 48% 42% at 90% 92%, #4fd8ff0c, transparent 60%)`,
          `linear-gradient(${COLORS.gridMinor}80 1px, transparent 1px)`,
          `linear-gradient(90deg, ${COLORS.gridMinor}80 1px, transparent 1px)`,
        ].join(', '),
        backgroundSize: `auto, auto, ${gridSize}px ${gridSize}px, ${gridSize}px ${gridSize}px`,
        fontFamily: FONT_SANS,
        color: COLORS.text,
        overflow: 'hidden',
        ...style,
      }}
    >
      {children}
      {/* vignette */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          boxShadow: 'inset 0 0 260px rgba(0,0,0,0.82)',
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.18), transparent 22%, transparent 78%, rgba(0,0,0,0.32))',
        }}
      />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ */
/* Panels                                                              */
/* ------------------------------------------------------------------ */

export const CornerBrackets: React.FC<{ color?: string; size?: number; inset?: number }> = ({
  color = COLORS.borderBright,
  size = 14,
  inset = -1,
}) => {
  const common: CSSProperties = {
    position: 'absolute',
    width: size,
    height: size,
    borderColor: color,
    borderStyle: 'solid',
    pointerEvents: 'none',
  };
  return (
    <>
      <div style={{ ...common, top: inset, left: inset, borderWidth: '1px 0 0 1px' }} />
      <div style={{ ...common, top: inset, right: inset, borderWidth: '1px 1px 0 0' }} />
      <div style={{ ...common, bottom: inset, left: inset, borderWidth: '0 0 1px 1px' }} />
      <div style={{ ...common, bottom: inset, right: inset, borderWidth: '0 1px 1px 0' }} />
    </>
  );
};

export const Panel: React.FC<{
  children?: ReactNode;
  style?: CSSProperties;
  brackets?: boolean;
  accent?: string;
}> = ({ children, style, brackets = true, accent = COLORS.cyan }) => (
  <div
    style={{
      position: 'relative',
      background:
        'linear-gradient(180deg, rgba(10,22,29,0.94) 0%, rgba(6,13,17,0.96) 100%)',
      border: `1px solid ${COLORS.border}`,
      borderRadius: 4,
      boxShadow: `inset 0 1px 0 ${accent}12, 0 18px 50px rgba(0,0,0,0.35)`,
      overflow: 'hidden',
      ...style,
    }}
  >
    {brackets && <CornerBrackets color={`${accent}55`} />}
    {children}
  </div>
);

/* ------------------------------------------------------------------ */
/* Typography bits                                                     */
/* ------------------------------------------------------------------ */

export const Kicker: React.FC<{
  children: ReactNode;
  color?: string;
  style?: CSSProperties;
}> = ({ children, color = COLORS.textDim, style }) => (
  <div
    style={{
      fontFamily: FONT_MONO,
      fontSize: 15,
      letterSpacing: 3.2,
      textTransform: 'uppercase',
      color,
      ...style,
    }}
  >
    {children}
  </div>
);

export const SectionLabel: React.FC<{
  children: ReactNode;
  color?: string;
  right?: ReactNode;
  style?: CSSProperties;
}> = ({ children, color = COLORS.cyan, right, style }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      ...style,
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ width: 7, height: 7, backgroundColor: color, boxShadow: `0 0 10px ${color}` }} />
      <span
        style={{
          fontFamily: FONT_MONO,
          fontSize: 14,
          letterSpacing: 2.6,
          textTransform: 'uppercase',
          color: COLORS.textDim,
        }}
      >
        {children}
      </span>
    </div>
    {right}
  </div>
);

export const Chip: React.FC<{
  children: ReactNode;
  color?: string;
  fill?: boolean;
  style?: CSSProperties;
}> = ({ children, color = COLORS.cyan, fill = false, style }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 7,
      padding: '4px 10px',
      border: `1px solid ${color}66`,
      borderRadius: 3,
      backgroundColor: fill ? `${color}22` : 'transparent',
      color,
      fontFamily: FONT_MONO,
      fontSize: 13,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      whiteSpace: 'nowrap',
      ...style,
    }}
  >
    {children}
  </span>
);

export const StatusDot: React.FC<{ color?: string; size?: number; pulse?: number }> = ({
  color = COLORS.red,
  size = 8,
  pulse = 0.4,
}) => (
  <span
    style={{
      display: 'inline-block',
      width: size,
      height: size,
      borderRadius: '50%',
      backgroundColor: color,
      boxShadow: `0 0 ${8 + pulse * 14}px ${color}`,
      opacity: 0.7 + pulse * 0.3,
      flex: 'none',
    }}
  />
);

/* ------------------------------------------------------------------ */
/* Decorative                                                          */
/* ------------------------------------------------------------------ */

export const Scanlines: React.FC<{ opacity?: number }> = ({ opacity = 0.16 }) => (
  <AbsoluteFill
    style={{
      pointerEvents: 'none',
      opacity,
      backgroundImage:
        'repeating-linear-gradient(0deg, rgba(255,255,255,0.045) 0px, rgba(255,255,255,0.045) 1px, transparent 1px, transparent 4px)',
      mixBlendMode: 'overlay',
    }}
  />
);

export const ProgressBar: React.FC<{
  value: number;
  color?: string;
  height?: number;
  track?: string;
  style?: CSSProperties;
}> = ({ value, color = COLORS.cyan, height = 3, track = '#122029', style }) => (
  <div style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden', ...style }}>
    <div
      style={{
        height: '100%',
        width: `${Math.max(0, Math.min(1, value)) * 100}%`,
        backgroundColor: color,
        boxShadow: `0 0 10px ${color}`,
      }}
    />
  </div>
);

export const Hairline: React.FC<{ color?: string; style?: CSSProperties }> = ({
  color = COLORS.border,
  style,
}) => <div style={{ height: 1, backgroundColor: color, ...style }} />;

import { Composition } from 'remotion';
import { CaseExhibit, TOTAL_FRAMES } from './CaseExhibit';
import type { CaseExhibitProps } from './lib/types';

export const RemotionRoot: React.FC = () => (
  <Composition
    id="CaseExhibit"
    component={CaseExhibit}
    durationInFrames={TOTAL_FRAMES}
    fps={30}
    width={1920}
    height={1080}
    defaultProps={{ scene: null, verify: null, facts: null } satisfies CaseExhibitProps}
  />
);

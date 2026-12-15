/** Shared visual language for the forensic exhibit. */

export const COLORS = {
  bg: '#05090c',
  bgDeep: '#030608',
  panel: '#071015',
  panelRaised: '#0a161d',
  border: '#1b2e3a',
  borderBright: '#2d5668',
  gridMinor: '#10202a',
  gridMajor: '#1b2e3a',
  text: '#dbeaf3',
  textDim: '#7f93a3',
  textFaint: '#3f5563',
  cyan: '#4fd8ff',
  cyanDim: '#2f9fbf',
  green: '#45e0a8',
  amber: '#ffc857',
  red: '#ff5a6a',
  orange: '#ff9f45',
  purple: '#b78cff',
  pink: '#ff6ec7',
  white: '#eef8ff',
} as const;

export const FONT_SANS = "'DejaVu Sans', 'Liberation Sans', 'Helvetica Neue', Arial, sans-serif";
export const FONT_MONO = "'DejaVu Sans Mono', 'Liberation Mono', 'SFMono-Regular', Menlo, monospace";
export const FONT_SERIF = "'DejaVu Serif', 'Liberation Serif', Georgia, serif";

export const ACCOUNT_COLORS: Record<string, string> = {
  witness: COLORS.amber,
  telemetry: COLORS.cyan,
  official: COLORS.purple,
  reconstructed: COLORS.pink,
};

export const EVENT_COLORS: Record<string, string> = {
  impact: '#ff5a6a',
  near_miss: '#ff9f45',
  loss_of_control: '#ff5a6a',
  engine_failure: '#ff9f45',
  power_loss: '#ffcf5a',
  ditching: '#4fd8ff',
  grounding: '#c9a46a',
  bridge_collapse: '#ff5a6a',
  fire: '#ff7043',
  evacuation: '#ffc857',
  mayday: '#ff5a6a',
  turn: '#b78cff',
  climb: '#45e0a8',
  descent: '#3ac7c7',
  level_flight: '#7fb3d5',
  other: '#8fa3b3',
};

export const SEVERITY_COLORS: Record<string, string> = {
  low: '#45e0a8',
  medium: '#ffc857',
  high: '#ff9f45',
  critical: '#ff5a6a',
};

export const LANDMARK_COLORS: Record<string, string> = {
  shoreline: '#3f8fb0',
  bridge: '#c9a46a',
  pier: '#a08b6a',
  channel: '#2f9fbf',
  airport: '#6fb3ff',
  runway: '#5f7fa0',
  road: '#7d8590',
  building: '#8a8f99',
  buoy: '#4fd1c5',
  tower: '#c2a25a',
  other: '#66798a',
};

export const ENTITY_COLORS = ['#4fd8ff', '#45e0a8', '#ffc857', '#ff6ec7', '#b78cff', '#ff9f45'];

export function trackColor(accountType: string): string {
  return ACCOUNT_COLORS[accountType] ?? '#8fa3b3';
}

export function eventColor(kind: string): string {
  return EVENT_COLORS[kind] ?? EVENT_COLORS.other;
}

export function severityColor(severity: string): string {
  return SEVERITY_COLORS[severity] ?? '#8fa3b3';
}

export function landmarkColor(kind: string): string {
  return LANDMARK_COLORS[kind] ?? LANDMARK_COLORS.other;
}

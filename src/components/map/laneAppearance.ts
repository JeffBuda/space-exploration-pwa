import type { LaneIntelView, MapLens } from '@/lib/mapLens';

export interface LaneAppearanceInput {
  distanceLY: number;
  isActive: boolean;
  isPirated: boolean;
  /** Undefined reads as the route lens. */
  lens: MapLens | undefined;
  intel: LaneIntelView | undefined;
}

export interface LaneAppearance {
  stroke: string;
  /** Lanes not in play for the lens fade back. */
  opacity: number;
  label: string;
}

const MUTED = 'hsl(var(--border))';

/** The stroke colour: red for pirates, the route colour on the plan, risk colours in the Risk lens. */
function strokeFor({ isActive, isPirated, lens, intel }: LaneAppearanceInput): string {
  if (isPirated) return 'hsl(var(--destructive))';
  if (lens === 'risk' && intel?.kind === 'clear') return 'hsl(var(--color-success))';
  return isActive ? 'hsl(var(--primary))' : MUTED;
}

/** The pill text: length, with ☠ for known pirates, ✓ for known clear and the prior otherwise (Risk lens). */
function labelFor(input: LaneAppearanceInput): string {
  const { distanceLY, isPirated, lens, intel } = input;
  if (isPirated) return `☠ ${distanceLY} LY`;
  if (lens !== 'risk' || !intel) return `${distanceLY} LY`;
  return intel.kind === 'clear' ? `✓ ${distanceLY} LY` : `${intel.prior} ☠`;
}

/** How one lane looks under the current lens. Reads only earned intel, never the seeded flag. */
export function laneAppearance(input: LaneAppearanceInput): LaneAppearance {
  const isFaded = (input.lens === 'codex' || input.lens === 'ports') && !input.isActive;
  return { stroke: strokeFor(input), opacity: isFaded ? 0.35 : 1, label: labelFor(input) };
}

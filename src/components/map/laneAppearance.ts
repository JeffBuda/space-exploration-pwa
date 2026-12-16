import { formatLaneDistance, type MapZoomTier } from '@/lib/mapZoomTier';

export interface LaneAppearanceInput {
  distanceLY: number;
  tier: MapZoomTier;
  /** On the planned course. */
  isActive: boolean;
  /** Earned intel: pirates were met (or seen by a probe) on this lane. */
  isPirated: boolean;
  /** On the shortest path to an active contract's destination. */
  isContract: boolean;
}

export interface LaneAppearance {
  stroke: string;
  /** The distance only: contract and pirate state never share the label. */
  label: string;
  /** Lanes that matter (planned, contract, pirated) keep their label at any length. */
  isEssential: boolean;
}

/** Distance pill metrics, shared with the drawing so the fit test matches what is drawn. */
export const PILL_CHAR_WIDTH_PX = 8.2;
export const PILL_PADDING_PX = 10;
/** A lane shorter than its pill plus this clearance (both star glyphs) drops its pill. */
const PILL_CLEARANCE_PX = 56;

/** Whether a lane of `lengthPx` has room for a pill of `text` between its two stars. */
export function pillFits(lengthPx: number, text: string): boolean {
  return lengthPx >= text.length * PILL_CHAR_WIDTH_PX + PILL_PADDING_PX + PILL_CLEARANCE_PX;
}

const MUTED = 'hsl(var(--border))';
export const CONTRACT_STROKE = 'hsl(var(--accent))';
export const HAZARD_STROKE = 'hsl(var(--destructive))';

/** Contract beats plan beats hazard on the lane itself; the hazard keeps its own offset channel. */
function strokeFor({ isActive, isPirated, isContract }: LaneAppearanceInput): string {
  if (isContract) return CONTRACT_STROKE;
  if (isPirated) return HAZARD_STROKE;
  return isActive ? 'hsl(var(--primary))' : MUTED;
}

/** How one lane looks. Reads only earned intel, never the seeded pirate flag. */
export function laneAppearance(input: LaneAppearanceInput): LaneAppearance {
  return {
    stroke: strokeFor(input),
    label: formatLaneDistance(input.distanceLY, input.tier),
    isEssential: input.isActive || input.isContract || input.isPirated,
  };
}

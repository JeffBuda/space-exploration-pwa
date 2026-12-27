export type FactTone = 'default' | 'caution' | 'danger' | 'success';

/** The value colour of a fact, shared by the FactList rows and the StatTiles tiles. */
export const FACT_TONE_CLASSES: Record<FactTone, string> = {
  default: 'text-foreground',
  caution: 'text-warning',
  danger: 'text-danger',
  success: 'text-success',
};

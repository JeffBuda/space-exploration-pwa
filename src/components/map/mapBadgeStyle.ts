import type { MapBadgeTone } from '@/lib/mapBadges';

/** Radius of a badge's chip, in glyph px. */
export const BADGE_CHIP_RADIUS = 9;

/** The tone as a text colour, for the HTML beside the map (the telemetry lines). */
export const BADGE_TONE_TEXT: Readonly<Record<MapBadgeTone, string>> = {
  info: 'text-primary',
  success: 'text-[hsl(var(--color-success))]',
  warning: 'text-[hsl(var(--color-warning))]',
  danger: 'text-[hsl(var(--color-danger))]',
};

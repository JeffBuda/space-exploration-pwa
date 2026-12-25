import { lookup } from '@/lib/records';
import type { MapBadgeKind, MapBadgeTone } from '@/lib/mapBadges';
import { BADGE_CHIP_RADIUS } from './mapBadgeStyle';

const TONE_COLOR: Readonly<Record<MapBadgeTone, string>> = {
  info: 'hsl(var(--primary))',
  success: 'hsl(var(--color-success))',
  warning: 'hsl(var(--color-warning))',
  danger: 'hsl(var(--color-danger))',
};

/** A silhouette per kind, so the four read apart without relying on colour. */
const GLYPH_PATH: Readonly<Record<MapBadgeKind, string>> = {
  delivery: 'M-4.5 -4.5H4.5V4.5H-4.5Z M-4.5 -0.5H4.5 M0 -4.5V-0.5',
  colony: 'M-5.5 1L0 -4.5L5.5 1 M-3.5 0V5H3.5V0',
  bot: 'M0 -5L4.3 -2.5V2.5L0 5L-4.3 2.5V-2.5Z',
  freighter: 'M1.5 -5.5L-3 0.5H0L-1.5 5.5L3.5 -1H0.5Z',
};

export interface MapBadgeGlyphProps {
  kind: MapBadgeKind;
  tone: MapBadgeTone;
}

/**
 * One badge chip centred on the origin. The ring says how pressing the item is without colour
 * alone: solid is routine, dashed needs attention, and a filled chip is a fault or an expiry.
 */
export function MapBadgeGlyph({ kind, tone }: MapBadgeGlyphProps) {
  const color = lookup(TONE_COLOR, tone) ?? TONE_COLOR.info;
  const filled = tone === 'danger';
  return (
    <g data-testid={`map-badge-${kind}`} data-tone={tone}>
      <circle
        r={BADGE_CHIP_RADIUS}
        fill={filled ? color : 'hsl(var(--background))'}
        stroke={color}
        strokeWidth={1.6}
        strokeDasharray={tone === 'warning' ? '3 2' : undefined}
      />
      <path
        d={lookup(GLYPH_PATH, kind) ?? GLYPH_PATH.delivery}
        fill="none"
        stroke={filled ? 'hsl(var(--background))' : color}
        strokeWidth={1.4}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {kind === 'bot' ? <circle r={1.3} fill={filled ? 'hsl(var(--background))' : color} /> : null}
    </g>
  );
}

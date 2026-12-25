import { MAP_LABEL_FONT_PX } from './StarNodeLabel';
import { MapBadgeGlyph } from './MapBadgeGlyph';
import { BADGE_CHIP_RADIUS } from './mapBadgeStyle';
import type { MapBadge } from '@/lib/mapBadges';

/** Centre-to-centre distance of neighbouring chips, glyph px. */
const CHIP_SPACING = 26;
/** Chips sit above the star, clear of its status rings. */
const ROW_Y = -(BADGE_CHIP_RADIUS + 19);

const COUNT_OUTLINE = {
  stroke: 'hsl(var(--space))',
  strokeWidth: 3,
  strokeLinejoin: 'round',
  paintOrder: 'stroke',
} as const;

export interface StarNodeBadgesProps {
  badges: readonly MapBadge[];
}

/**
 * The state a star carries (deliveries due, colonies, hacked bots, a freighter to breach) as a
 * row of chips above it. Decorative: the same facts are in the star's accessible description and its
 * telemetry card. A count shows beside a chip that stands for more than one item.
 */
export function StarNodeBadges({ badges }: StarNodeBadgesProps) {
  const first = -((badges.length - 1) * CHIP_SPACING) / 2;
  return (
    <g data-testid="star-badges" aria-hidden="true" className="pointer-events-none">
      {badges.map((badge, index) => (
        <g key={badge.kind} transform={`translate(${first + index * CHIP_SPACING}, ${ROW_Y})`}>
          <MapBadgeGlyph kind={badge.kind} tone={badge.tone} />
          {badge.count > 1 ? (
            <text
              x={BADGE_CHIP_RADIUS - 2}
              y={BADGE_CHIP_RADIUS + 2}
              fill="hsl(var(--foreground))"
              fontSize={MAP_LABEL_FONT_PX}
              fontWeight="bold"
              className="font-mono"
              data-testid={`map-badge-count-${badge.kind}`}
              {...COUNT_OUTLINE}
            >
              {badge.count}
            </text>
          ) : null}
        </g>
      ))}
    </g>
  );
}

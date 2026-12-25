import { MAP_BADGE_LABELS, type MapBadgeKind } from '@/lib/mapBadges';
import { MapBadgeGlyph } from './MapBadgeGlyph';
import { BADGE_CHIP_RADIUS } from './mapBadgeStyle';

const SIZE = BADGE_CHIP_RADIUS * 2 + 4;

export interface MapBadgeKeyProps {
  /** The kinds on the map right now, in key order; nothing renders when none are. */
  kinds: readonly MapBadgeKind[];
}

/** What each badge on the map stands for, so a chip never needs guessing. */
export function MapBadgeKey({ kinds }: MapBadgeKeyProps) {
  if (kinds.length === 0) return null;
  return (
    <ul
      data-testid="map-badge-key"
      aria-label="Map badges"
      className="flex flex-wrap gap-x-3 gap-y-1"
    >
      {kinds.map((kind) => (
        <li key={kind} className="flex items-center gap-1 text-label text-muted-foreground">
          <svg
            width={SIZE}
            height={SIZE}
            viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`}
            aria-hidden="true"
          >
            <MapBadgeGlyph kind={kind} tone="info" />
          </svg>
          {MAP_BADGE_LABELS[kind]}
        </li>
      ))}
    </ul>
  );
}

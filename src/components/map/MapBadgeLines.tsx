import { MAP_BADGE_LABELS, type MapBadge } from '@/lib/mapBadges';
import { cn } from '@/lib/utils';
import { BADGE_TONE_TEXT } from './mapBadgeStyle';

export interface MapBadgeLinesProps {
  badges?: readonly MapBadge[];
}

/** What a star carries, one line per delivery, colony, hacked bot or freighter, in the telemetry card. */
export function MapBadgeLines({ badges = [] }: MapBadgeLinesProps) {
  if (badges.length === 0) return null;
  return (
    <ul data-testid="map-badge-lines" aria-label="On this star" className="space-y-1 text-xs">
      {badges.flatMap((badge) =>
        badge.lines.map((line, index) => (
          <li key={`${badge.kind}-${String(index)}`} className="flex items-baseline gap-2">
            <span
              className={cn(
                'shrink-0 font-semibold tracking-wide uppercase',
                BADGE_TONE_TEXT[badge.tone]
              )}
            >
              {MAP_BADGE_LABELS[badge.kind]}
            </span>
            <span className="text-foreground">{line}</span>
          </li>
        ))
      )}
    </ul>
  );
}

import { formatDuration } from '@/lib/game';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import { plural, type ProbeMarkerView } from '@/lib/probeView';
import { lookup } from '@/lib/records';
import type { StarNode } from '@/engine/mapTypes';

/**
 * The card under a probe's dot, trimmed by zoom: the sector overview names the probe, closer in
 * adds its range, and the system and deep zooms add its next stop and what it has found. The
 * next stop is named only when the map shows that star, so the fog of war never leaks.
 */
export function probeMarkerLabelLines(
  marker: ProbeMarkerView,
  tier: MapZoomTier,
  nodes: Readonly<Record<string, StarNode>>
): readonly string[] {
  if (tier === 'sector') return [marker.name];
  const range = `${String(marker.remainingLY)} LY`;
  if (tier === 'nav') return [marker.name, range];
  const nextName = lookup(nodes, marker.toNodeId)?.name ?? 'uncharted space';
  const progress = marker.faulted
    ? 'Faulted'
    : `→ ${nextName} ${formatDuration(marker.etaSeconds)}`;
  const found = [
    plural(marker.systemsCount, 'system'),
    plural(marker.bodiesCount, 'body', 'bodies'),
    plural(marker.elementsCount, 'element'),
  ].join(' · ');
  return [marker.name, range, progress, found];
}

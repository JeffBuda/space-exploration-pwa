import { NodePeek, type NodePeekActions } from '@/components/map/NodePeek';
import type { StarNode } from '@/engine/mapTypes';
import type { MapBadges } from '@/lib/mapBadges';
import { lookup } from '@/lib/records';
import { cn } from '@/lib/utils';

export interface DesktopMapOverlaysProps {
  currentLocationId: string;
  /** The star under the pointer or keyboard focus: a read-only preview that never takes a click. */
  hoveredNode: StarNode | null;
  /** The star the last click pinned; it stays until closed or another star is clicked. */
  pinnedNode: StarNode | null;
  nodePeek?: NodePeekActions;
  nodeBadges?: MapBadges;
  onClosePeek: () => void;
}

/**
 * The desktop telemetry card at the bottom left of the Star Map: the hovered star as a preview,
 * else the pinned one. It floats over the map so a hover never resizes it, and it leaves the right
 * edge to the docked phase sheet.
 */
export function DesktopMapOverlays(props: DesktopMapOverlaysProps) {
  const { hoveredNode, pinnedNode, nodePeek } = props;
  const preview = hoveredNode !== null && hoveredNode.id !== pinnedNode?.id;
  const shown = preview ? hoveredNode : pinnedNode;
  if (!shown) return null;
  return (
    <div
      data-testid="map-inspector"
      data-preview={preview || undefined}
      className={cn(
        'absolute bottom-2 left-2 z-10 w-[min(26rem,calc(100%-1rem))]',
        preview && 'pointer-events-none'
      )}
    >
      <NodePeek
        node={shown}
        mode="edit_route"
        isCurrent={shown.id === props.currentLocationId}
        badges={props.nodeBadges ? lookup(props.nodeBadges, shown.id) : undefined}
        actions={preview ? undefined : nodePeek}
        onClose={props.onClosePeek}
      />
    </div>
  );
}

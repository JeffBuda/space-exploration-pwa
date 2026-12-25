import { NodePeek, type NodePeekActions } from '@/components/map/NodePeek';
import { ShipStatusCard } from '@/components/map/ShipStatusCard';
import type { StarNode } from '@/engine/mapTypes';
import type { ShipStatusView } from '@/lib/shipStatus';
import { cn } from '@/lib/utils';

export interface DesktopMapOverlaysProps {
  status?: ShipStatusView | null;
  currentLocationId: string;
  /** The star under the pointer or keyboard focus: a read-only preview that never takes a click. */
  hoveredNode: StarNode | null;
  /** The star the last click pinned; it stays until closed or another star is clicked. */
  pinnedNode: StarNode | null;
  nodePeek?: NodePeekActions;
  onClosePeek: () => void;
}

/**
 * Desktop overlays on the Star Map: the ship's status at the top left and a star's telemetry at
 * the bottom left (the hovered star as a preview, else the pinned one). They float over the map
 * so a hover never resizes it, and they leave the right edge to the docked phase sheet.
 */
export function DesktopMapOverlays(props: DesktopMapOverlaysProps) {
  const { status, hoveredNode, pinnedNode, nodePeek } = props;
  const preview = hoveredNode !== null && hoveredNode.id !== pinnedNode?.id;
  const shown = preview ? hoveredNode : pinnedNode;
  return (
    <>
      {status ? (
        <div className="absolute top-14 left-2 z-10 max-w-[calc(100%-1rem)]">
          <ShipStatusCard {...status} />
        </div>
      ) : null}
      {shown ? (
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
            actions={preview ? undefined : nodePeek}
            onClose={props.onClosePeek}
          />
        </div>
      ) : null}
    </>
  );
}

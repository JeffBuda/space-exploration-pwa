import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { StarMapCanvas, type StarMapCanvasProps } from '@/components/map/StarMapCanvas';
import { FLOATING_SURFACE_CLASS } from '@/lib/floatingSurface';
import { noop } from '@/lib/noop';
import { lookup } from '@/lib/records';
import { cn } from '@/lib/utils';
import type { StarNode } from '@/engine/mapTypes';

export type TransitMapProps = Omit<
  StarMapCanvasProps,
  | 'mode'
  | 'readOnly'
  | 'inspectedNodeId'
  | 'onModeChange'
  | 'onEditModeNodeTap'
  | 'onInfoModeNodeTap'
>;

function InspectedStrip({ node }: { node: StarNode }) {
  return (
    <div
      data-testid="transit-inspected"
      className={cn(
        'pointer-events-auto absolute inset-x-2 top-14 z-10 flex items-center gap-2 rounded-lg border border-border px-3 py-1.5',
        FLOATING_SURFACE_CLASS
      )}
    >
      <span className="text-body font-semibold text-foreground">{node.name}</span>
      <StatusBadge tone={node.safety === 'Safe' ? 'success' : 'danger'} compact>
        {node.safety}
      </StatusBadge>
      {node.hasSpaceport ? (
        <StatusBadge tone="neutral" compact>
          Port
        </StatusBadge>
      ) : null}
    </div>
  );
}

/**
 * TransitMap — the star map while warping. The ship moves along its lane; the player can pan,
 * zoom and tap a system to inspect it, but cannot plot a route mid-warp.
 */
export function TransitMap(props: TransitMapProps) {
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const inspected = inspectedId ? lookup(props.nodes, inspectedId) : undefined;
  return (
    <div className="relative h-full w-full">
      <StarMapCanvas
        {...props}
        readOnly
        floatingControls
        mode="info"
        inspectedNodeId={inspectedId}
        onModeChange={noop}
        onEditModeNodeTap={noop}
        onInfoModeNodeTap={setInspectedId}
      />
      {inspected ? <InspectedStrip node={inspected} /> : null}
    </div>
  );
}

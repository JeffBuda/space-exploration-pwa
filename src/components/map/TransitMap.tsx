import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { StarMapCanvas, type StarMapCanvasProps } from '@/components/map/StarMapCanvas';
import { noop } from '@/lib/noop';
import { lookup } from '@/lib/records';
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
      className="flex shrink-0 items-center gap-2 border-t border-border bg-card px-3 py-1.5"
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
    <div className="absolute inset-0 flex flex-col">
      <div className="min-h-0 flex-1">
        <StarMapCanvas
          {...props}
          readOnly
          mode="info"
          inspectedNodeId={inspectedId}
          onModeChange={noop}
          onEditModeNodeTap={noop}
          onInfoModeNodeTap={setInspectedId}
        />
      </div>
      {inspected ? <InspectedStrip node={inspected} /> : null}
    </div>
  );
}

import type { ReactNode } from 'react';
import { MapStage, type MapStageProps } from '@/components/map/MapStage';
import { noop } from '@/lib/noop';
import {
  STAGE_COURSE,
  STAGE_EDGES,
  STAGE_NODES,
  STAGE_NO_COURSE,
  STAGE_ROUTE_SHEET,
} from './mapStageData';

/** The Star Map stage with story fixtures filled in; any prop can be overridden. */
export function DemoMapStage({
  children,
  ...over
}: Partial<MapStageProps> & { children?: ReactNode }) {
  const planned = over.activeRoute?.length !== 0 && over.activeRoute !== undefined;
  return (
    <MapStage
      nodes={STAGE_NODES}
      edges={STAGE_EDGES}
      currentLocationId="sol"
      routeAnchorId="sol"
      activeRoute={[]}
      routeSheet={planned ? STAGE_ROUTE_SHEET : null}
      summary={planned ? STAGE_COURSE : STAGE_NO_COURSE}
      anchorNode={STAGE_NODES.sol}
      onEditModeNodeTap={noop}
      onRemoveStopAtIndex={noop}
      onEngageWarp={noop}
      onClearRoute={noop}
      nodePeek={{ onScanSystem: noop, isCurrentSystemScanned: true, currentEnergy: 86 }}
      {...over}
    >
      {children}
    </MapStage>
  );
}

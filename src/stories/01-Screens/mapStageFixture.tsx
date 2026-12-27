import type { ReactNode } from 'react';
import { MapStage, type MapStageProps } from '@/components/map/MapStage';
import type { MapSelection } from '@/lib/mapSelection';
import { noop } from '@/lib/noop';
import { describeStageSelection, useDemoSelection } from './mapStageSelection';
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
  initialSelection = null,
  ...over
}: Partial<MapStageProps> & { children?: ReactNode; initialSelection?: MapSelection | null }) {
  const selection = useDemoSelection(initialSelection);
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
      selection={selection}
      describeSelection={describeStageSelection}
      {...over}
    >
      {children}
    </MapStage>
  );
}

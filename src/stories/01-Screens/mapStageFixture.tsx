import type { ReactNode } from 'react';
import { MapStage, type MapStageProps } from '@/components/map/MapStage';
import { useMapSelection } from '@/hooks/useMapSelection';
import type { MapSelection } from '@/lib/mapSelection';
import { noop } from '@/lib/noop';
import {
  STAGE_COURSE,
  STAGE_EDGES,
  STAGE_NODES,
  STAGE_NO_COURSE,
  STAGE_ROUTE_SHEET,
  describeStageSelection,
} from './mapStageData';

type DemoMapStageProps = Partial<Omit<MapStageProps, 'selection'>> & {
  children?: ReactNode;
  /** A star or body that is already picked, so its sheet is open. */
  initialSelection?: MapSelection | null;
};

/** The Star Map stage with story fixtures filled in; any prop can be overridden. */
export function DemoMapStage({ children, initialSelection = null, ...over }: DemoMapStageProps) {
  const selection = useMapSelection('STAR_SYSTEM_HUB', initialSelection);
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

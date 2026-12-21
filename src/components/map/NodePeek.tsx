import { Orbit, Radar } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { GAME_CONSTANTS } from '@/engine/constants';
import type { MapInteractionMode, StarNode } from '@/engine/mapTypes';
import { formatWholeNumber } from '@/lib/formatNumber';
import { SystemInfoPeekCard } from './SystemInfoPeekCard';

/** What the telemetry peek of the ship's own system can do; absent actions are not offered. */
export interface NodePeekActions {
  /** Scan System: reveals the lanes out of the ship's own system. */
  onScanSystem?: () => void;
  isCurrentSystemScanned?: boolean;
  currentEnergy?: number;
  /** Opens the orbit sheet of the ship's own system. */
  onInspectSystem?: () => void;
}

export interface NodePeekProps {
  node: StarNode;
  mode: MapInteractionMode;
  isCurrent: boolean;
  actions?: NodePeekActions;
  onClose: () => void;
}

function CurrentSystemActions({ actions }: { actions: NodePeekActions }) {
  const cost = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;
  const needsScan = actions.onScanSystem !== undefined && actions.isCurrentSystemScanned === false;
  return (
    <>
      {needsScan ? (
        <ActionButton
          variant="default"
          disabled={(actions.currentEnergy ?? cost) < cost}
          onClick={actions.onScanSystem}
        >
          <Radar className="mr-2 h-4 w-4" /> {`Scan System (${formatWholeNumber(cost)} EN)`}
        </ActionButton>
      ) : null}
      {actions.onInspectSystem ? (
        <ActionButton variant="secondary" onClick={actions.onInspectSystem}>
          <Orbit className="mr-2 h-4 w-4" /> Inspect System / Orbit
        </ActionButton>
      ) : null}
    </>
  );
}

/**
 * NodePeek — the telemetry sheet of a tapped star. Another system is read-only (its frontier
 * state is shown, never an action); the ship's own system also offers Scan System while it is
 * unscanned, and its orbit sheet. Nothing here reads or writes the route.
 */
export function NodePeek({ node, mode, isCurrent, actions, onClose }: NodePeekProps) {
  return (
    <SystemInfoPeekCard
      node={node}
      mode={mode}
      isCurrent={isCurrent}
      onClose={onClose}
      actions={isCurrent && actions ? <CurrentSystemActions actions={actions} /> : undefined}
    />
  );
}

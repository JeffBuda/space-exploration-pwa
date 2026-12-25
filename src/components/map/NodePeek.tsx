import { Radar } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { GAME_CONSTANTS } from '@/engine/constants';
import type { MapInteractionMode, StarNode } from '@/engine/mapTypes';
import { formatWholeNumber } from '@/lib/formatNumber';
import type { MapBadge } from '@/lib/mapBadges';
import { SystemInfoPeekCard } from './SystemInfoPeekCard';

/** What the telemetry peek of the ship's own system can do; absent actions are not offered. */
export interface NodePeekActions {
  /** Scan System: reveals the lanes out of the ship's own system. */
  onScanSystem?: () => void;
  isCurrentSystemScanned?: boolean;
  currentEnergy?: number;
}

export interface NodePeekProps {
  node: StarNode;
  mode: MapInteractionMode;
  isCurrent: boolean;
  badges?: readonly MapBadge[];
  actions?: NodePeekActions;
  onClose: () => void;
}

function CurrentSystemActions({ actions }: { actions: NodePeekActions }) {
  const cost = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;
  const needsScan = actions.onScanSystem !== undefined && actions.isCurrentSystemScanned === false;
  return needsScan ? (
    <ActionButton
      variant="default"
      disabled={(actions.currentEnergy ?? cost) < cost}
      onClick={actions.onScanSystem}
    >
      <Radar className="mr-2 h-4 w-4" /> {`Scan System (${formatWholeNumber(cost)} EN)`}
    </ActionButton>
  ) : null;
}

/**
 * NodePeek — the telemetry sheet of a tapped star. Another system is read-only (its frontier
 * state is shown, never an action); the ship's own system also offers Scan System while it is
 * unscanned. Nothing here reads or writes the route.
 */
export function NodePeek({ node, mode, isCurrent, badges, actions, onClose }: NodePeekProps) {
  return (
    <SystemInfoPeekCard
      node={node}
      mode={mode}
      isCurrent={isCurrent}
      badges={badges}
      onClose={onClose}
      actions={isCurrent && actions ? <CurrentSystemActions actions={actions} /> : undefined}
    />
  );
}

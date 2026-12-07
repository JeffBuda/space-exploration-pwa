import { DISCOVERY_CONSTANTS } from '@/engine/starMapDiscovery';
import type { RouteSummary } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';

export interface RouteActionDockProps {
  summary: RouteSummary;
  currentEnergy: number;
  maxEnergy: number;
  /** True when the current system still needs scanning to reveal its outgoing routes. */
  needsScan: boolean;
  onScanSystem?: () => void;
  onClearRoute: () => void;
  onEngageWarp: () => void;
}

function ScanSystemButton({
  currentEnergy,
  onScan,
}: {
  currentEnergy: number;
  onScan?: () => void;
}) {
  const cost = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;
  return (
    <ActionButton
      variant="default"
      className="w-full"
      disabled={!onScan || currentEnergy < cost}
      onClick={onScan}
    >
      {`Scan System (${cost} EN)`}
    </ActionButton>
  );
}

function DockHint({ children }: { children: React.ReactNode }) {
  return <div className="text-center text-xs text-[hsl(var(--color-danger))]">{children}</div>;
}

function ClearSetRouteRow({
  summary,
  isPrimarySetRoute,
  onClearRoute,
  onEngageWarp,
}: Pick<RouteActionDockProps, 'summary' | 'onClearRoute' | 'onEngageWarp'> & {
  isPrimarySetRoute: boolean;
}) {
  const hasLegs = summary.legs.length > 0;
  return (
    <div className="flex gap-2">
      <ActionButton
        variant="secondary"
        disabled={!hasLegs}
        onClick={onClearRoute}
        className="flex-1"
      >
        Clear
      </ActionButton>
      <ActionButton
        variant={isPrimarySetRoute ? 'default' : 'secondary'}
        disabled={!hasLegs || !summary.canAfford}
        onClick={onEngageWarp}
        className="flex-2"
      >
        Set Route
      </ActionButton>
    </div>
  );
}

/**
 * RouteActionDock — the Nav tab's call-to-action stack, pinned to the bottom of
 * the drawer panel (thumb reach), mirroring each screen's action dock.
 * Exactly one primary (blue) CTA: Scan System at the edge of the known map,
 * otherwise Set Route. Clear / Set Route are hidden while there is nothing to clear or fly.
 */
export function RouteActionDock({
  summary,
  currentEnergy,
  maxEnergy,
  needsScan,
  onScanSystem,
  onClearRoute,
  onEngageWarp,
}: RouteActionDockProps) {
  const hasLegs = summary.legs.length > 0;
  const scanCost = DISCOVERY_CONSTANTS.SYSTEM_SCAN_ENERGY_COST;
  return (
    <div
      data-testid="route-action-dock"
      className="flex shrink-0 flex-col gap-1 border-t border-border bg-card p-2 pt-1.5 [&_button]:min-h-[48px]"
    >
      {hasLegs && !summary.canAfford ? (
        <DockHint>
          {`Insufficient Energy (Need ${summary.energyShortfall} EN · Max ${maxEnergy})`}
        </DockHint>
      ) : null}
      {needsScan && currentEnergy < scanCost ? (
        <DockHint>{`Not enough energy to scan (need ${scanCost} EN)`}</DockHint>
      ) : null}
      {needsScan ? <ScanSystemButton currentEnergy={currentEnergy} onScan={onScanSystem} /> : null}
      {!needsScan || hasLegs ? (
        <ClearSetRouteRow
          summary={summary}
          isPrimarySetRoute={!needsScan}
          onClearRoute={onClearRoute}
          onEngageWarp={onEngageWarp}
        />
      ) : null}
    </div>
  );
}

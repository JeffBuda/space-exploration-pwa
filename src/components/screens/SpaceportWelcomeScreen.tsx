import { ActionButton } from '@/components/elements/ActionButton';
import { Store, RotateCcw, ArrowRight, Map, ClipboardList } from 'lucide-react';
import type { RouteSummary } from '@/engine/mapTypes';
import { ReadyDeliveryList } from '@/components/contracts/ReadyDeliveryList';
import { readyDeliveries, type DeliveryItem, type SystemNameResolver } from '@/lib/contractView';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { ProbeLaunchView } from '@/lib/probeView';

function SpaceportHeader({ systemName }: { systemName: string }) {
  return <h2 className="text-lg font-bold text-foreground">{systemName} Spaceport</h2>;
}

function continueRouteCTA(routeSummary: RouteSummary | undefined) {
  const firstLeg = routeSummary?.legs[0];
  return {
    hasRoute: !!firstLeg,
    canAfford: routeSummary?.canAfford ?? false,
    energyShortfall: routeSummary?.energyShortfall ?? 0,
    firstLeg,
  };
}

function SpaceportActionButtons({
  hasRoute,
  canAfford,
  energyShortfall,
  firstLeg,
  onEnterMarket,
  onUndock,
  onContinueRoute,
  onOpenStarMap,
  jobBoardLabel,
  onOpenJobBoard,
}: {
  hasRoute: boolean;
  canAfford: boolean;
  energyShortfall: number;
  firstLeg?: { toNodeName: string; energyCost: number };
  onEnterMarket?: () => void;
  onUndock?: () => void;
  onContinueRoute?: () => void;
  onOpenStarMap?: () => void;
  jobBoardLabel: string;
  onOpenJobBoard?: () => void;
}) {
  return (
    <>
      <ActionButton variant="default" className="w-full" onClick={onEnterMarket}>
        <Store className="mr-2 h-4 w-4" /> Enter Spaceport Market
      </ActionButton>
      <ActionButton variant="secondary" className="w-full" onClick={onOpenJobBoard}>
        <ClipboardList className="mr-2 h-4 w-4" /> {jobBoardLabel}
      </ActionButton>
      <ActionButton variant="secondary" className="w-full" onClick={onOpenStarMap}>
        <Map className="mr-2 h-4 w-4" /> Open Star Map
      </ActionButton>
      <ActionButton variant="secondary" className="w-full" onClick={onUndock}>
        <RotateCcw className="mr-2 h-4 w-4" /> Undock to System Orbit
      </ActionButton>
      {hasRoute ? (
        <ActionButton
          variant="secondary"
          className="w-full"
          disabled={!canAfford}
          onClick={onContinueRoute}
        >
          <ArrowRight className="mr-2 h-4 w-4" />
          {canAfford
            ? `Continue Route → ${firstLeg?.toNodeName ?? 'Next'} (${firstLeg?.energyCost ?? 0} EN)`
            : `Insufficient Energy (Need ${energyShortfall} EN)`}
        </ActionButton>
      ) : null}
    </>
  );
}

export interface SpaceportActionDockProps {
  routeSummary?: RouteSummary;
  deliveries?: readonly DeliveryItem[];
  onEnterMarket?: () => void;
  onUndock?: () => void;
  onContinueRoute?: () => void;
  onOpenStarMap?: () => void;
  onOpenJobBoard?: () => void;
}

/**
 * SpaceportActionDock — the CTA stack, rendered in the Screen's action dock so it stays
 * visible (never inside the scrolling content): Enter Market (primary), Job Board, Open Star
 * Map, Undock to System Orbit, and Continue Route when queued legs remain.
 */
export function SpaceportActionDock({
  routeSummary,
  deliveries = [],
  ...handlers
}: SpaceportActionDockProps) {
  const cta = continueRouteCTA(routeSummary);
  const readyCount = readyDeliveries(deliveries).length;
  const jobBoardLabel = readyCount > 0 ? `Job Board (${readyCount} Ready)` : 'Job Board';
  return <SpaceportActionButtons {...cta} {...handlers} jobBoardLabel={jobBoardLabel} />;
}

/**
 * SpaceportWelcomeScreen — arrival at a Spaceport (SPACEPORT_WELCOME): the port heading,
 * deliveries ready to complete and the Launch Probe control. The CTA stack (Enter Market,
 * Job Board, Open Star Map, Undock, Continue Route) is `SpaceportActionDock`, rendered in
 * the Screen's action dock.
 */
export function SpaceportWelcomeScreen({
  systemName = 'Sol',
  deliveries = [],
  nameOf = (id) => id,
  onCompleteContract,
  probeLaunch,
}: {
  systemName?: string;
  /** Active contracts with delivery status; those due here render as Complete Delivery cards. */
  deliveries?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  onCompleteContract?: (contractId: string) => void;
  /** Launch Probe control; hidden when omitted. */
  probeLaunch?: ProbeLaunchView;
}) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <SpaceportHeader systemName={systemName} />
      {onCompleteContract ? (
        <ReadyDeliveryList items={deliveries} nameOf={nameOf} onComplete={onCompleteContract} />
      ) : null}
      {probeLaunch ? <ProbeLaunchPanel {...probeLaunch} /> : null}
    </div>
  );
}

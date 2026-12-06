import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Store, RotateCcw, ArrowRight, Shield, Map, ClipboardList } from 'lucide-react';
import type { RouteSummary } from '@/engine/mapTypes';
import { ReadyDeliveryList } from '@/components/contracts/ReadyDeliveryList';
import { readyDeliveries, type DeliveryItem, type SystemNameResolver } from '@/lib/contractView';
import { ProbeSection } from '@/components/probes/ProbeSection';
import type { ProbeBayView, ProbeLaunchView } from '@/lib/probeView';

function SpaceportHeader({ systemName }: { systemName: string }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
        <Store className="h-6 w-6 text-primary" />
      </div>
      <h2 className="text-lg font-bold text-foreground">{systemName} Spaceport</h2>
      <StatusBadge tone="active" compact>
        <Shield className="h-3 w-3" /> Port Secure
      </StatusBadge>
    </div>
  );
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

function SpaceportActions({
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
    <div className="w-full space-y-2">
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
    </div>
  );
}

/**
 * SpaceportWelcomeScreen — arrival at a Spaceport (SPACEPORT_WELCOME).
 * Port greeting, Enter Market (the single primary CTA), Job Board, Open Star Map,
 * Undock to System Orbit, and Continue Route when queued legs remain.
 */
export function SpaceportWelcomeScreen({
  systemName = 'Sol',
  routeSummary,
  onEnterMarket,
  onUndock,
  onContinueRoute,
  onOpenStarMap,
  deliveries = [],
  nameOf = (id) => id,
  onOpenJobBoard,
  onCompleteContract,
  probeBay,
  probeLaunch,
}: {
  systemName?: string;
  routeSummary?: RouteSummary;
  onEnterMarket?: () => void;
  onUndock?: () => void;
  onContinueRoute?: () => void;
  onOpenStarMap?: () => void;
  /** Active contracts with delivery status; those due here render as Complete Delivery cards. */
  deliveries?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  onOpenJobBoard?: () => void;
  onCompleteContract?: (contractId: string) => void;
  /** Probe Bay (buy) and Launch Probe controls; each hidden when omitted. */
  probeBay?: ProbeBayView;
  probeLaunch?: ProbeLaunchView;
}) {
  const cta = continueRouteCTA(routeSummary);
  const readyCount = readyDeliveries(deliveries).length;
  const jobBoardLabel = readyCount > 0 ? `Job Board (${readyCount} Ready)` : 'Job Board';

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <SpaceportHeader systemName={systemName} />
      {onCompleteContract ? (
        <ReadyDeliveryList items={deliveries} nameOf={nameOf} onComplete={onCompleteContract} />
      ) : null}
      <ProbeSection bay={probeBay} launch={probeLaunch} />
      <SpaceportActions
        jobBoardLabel={jobBoardLabel}
        onOpenJobBoard={onOpenJobBoard}
        hasRoute={cta.hasRoute}
        canAfford={cta.canAfford}
        energyShortfall={cta.energyShortfall}
        firstLeg={cta.firstLeg}
        onEnterMarket={onEnterMarket}
        onUndock={onUndock}
        onContinueRoute={onContinueRoute}
        onOpenStarMap={onOpenStarMap}
      />
    </div>
  );
}

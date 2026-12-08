import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack, DockFullWidth } from '@/components/elements/ActionDockGrid';
import { Store, RotateCcw, ArrowRight, Shield, Map, ClipboardList } from 'lucide-react';
import type { RouteSummary } from '@/engine/mapTypes';
import { ReadyDeliveryList } from '@/components/contracts/ReadyDeliveryList';
import { readyDeliveries, type DeliveryItem, type SystemNameResolver } from '@/lib/contractView';
import { ProbeSection } from '@/components/probes/ProbeSection';
import type { ProbeLaunchView } from '@/lib/probeView';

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

export interface SpaceportWelcomeActionDockProps {
  routeSummary?: RouteSummary;
  /** Active contracts; the Job Board label shows how many are ready here. */
  deliveries?: readonly DeliveryItem[];
  onEnterMarket?: () => void;
  onUndock?: () => void;
  onContinueRoute?: () => void;
  onOpenStarMap?: () => void;
  onOpenJobBoard?: () => void;
  /** Launch Probe control (kept out of the scrolling content); hidden when omitted. */
  probeLaunch?: ProbeLaunchView;
}

/** Action dock for the Spaceport welcome: every CTA stays visible above the drawer bar. */
export function SpaceportWelcomeActionDock({
  routeSummary,
  deliveries = [],
  onEnterMarket,
  onUndock,
  onContinueRoute,
  onOpenStarMap,
  onOpenJobBoard,
  probeLaunch,
}: SpaceportWelcomeActionDockProps) {
  const { hasRoute, canAfford, energyShortfall, firstLeg } = continueRouteCTA(routeSummary);
  const readyCount = readyDeliveries(deliveries).length;
  const jobBoardLabel = readyCount > 0 ? `Job Board (${readyCount} Ready)` : 'Job Board';
  return (
    <ActionDockGrid>
      {probeLaunch ? (
        <DockFullWidth>
          <ProbeSection launch={probeLaunch} />
        </DockFullWidth>
      ) : null}
      <ActionButton variant="secondary" className="w-full" onClick={onOpenJobBoard}>
        <ClipboardList className="mr-2 h-4 w-4" /> {jobBoardLabel}
      </ActionButton>
      <ActionButton variant="secondary" className="w-full" onClick={onOpenStarMap}>
        <Map className="mr-2 h-4 w-4" /> Open Star Map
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
      <DockBack>
        <ActionButton variant="secondary" className="w-full" onClick={onUndock}>
          <RotateCcw className="mr-2 h-4 w-4" /> Undock to System Orbit
        </ActionButton>
      </DockBack>
      <ActionButton variant="default" className="w-full" onClick={onEnterMarket}>
        <Store className="mr-2 h-4 w-4" /> Enter Spaceport Market
      </ActionButton>
    </ActionDockGrid>
  );
}

/**
 * SpaceportWelcomeScreen — arrival at a Spaceport (SPACEPORT_WELCOME) content: port
 * greeting, ready deliveries and Launch Probe. Its CTAs live in SpaceportWelcomeActionDock
 * (rendered via Screen's actionDock) so they are always visible; buying probes is
 * Market-only.
 */
export function SpaceportWelcomeScreen({
  systemName = 'Sol',
  deliveries = [],
  nameOf = (id) => id,
  onCompleteContract,
}: {
  systemName?: string;
  /** Active contracts with delivery status; those due here render as Complete Delivery cards. */
  deliveries?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  onCompleteContract?: (contractId: string) => void;
}) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <SpaceportHeader systemName={systemName} />
      {onCompleteContract ? (
        <ReadyDeliveryList items={deliveries} nameOf={nameOf} onComplete={onCompleteContract} />
      ) : null}
    </div>
  );
}

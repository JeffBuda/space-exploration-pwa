import { useState } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack, DockFullWidth } from '@/components/elements/ActionDockGrid';
import {
  Store,
  RotateCcw,
  ArrowRight,
  Map,
  ClipboardList,
  Radar,
  Package,
  Landmark,
  Bot,
} from 'lucide-react';
import type { RouteSummary } from '@/engine/mapTypes';
import { ReadyDeliveryList } from '@/components/contracts/ReadyDeliveryList';
import { type DeliveryItem, type SystemNameResolver } from '@/lib/contractView';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { ProbeLaunchView } from '@/lib/probeView';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatEnergyNeeded } from '@/lib/hudFormat';
import { HubTile, type PortHubBadges } from '@/components/screens/HubTile';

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
  onUndock?: () => void;
  onContinueRoute?: () => void;
}

function ContinueRouteButton({
  routeSummary,
  onContinueRoute,
}: Pick<SpaceportWelcomeActionDockProps, 'routeSummary' | 'onContinueRoute'>) {
  const { canAfford, energyShortfall, firstLeg } = continueRouteCTA(routeSummary);
  return (
    <ActionButton
      variant="secondary"
      className="w-full"
      disabled={!canAfford}
      onClick={onContinueRoute}
    >
      <ArrowRight className="mr-2 h-4 w-4" />
      {canAfford
        ? `Continue Route → ${firstLeg?.toNodeName ?? 'Next'} (${formatWholeNumber(firstLeg?.energyCost ?? 0)} EN)`
        : `Insufficient Energy (Need ${formatEnergyNeeded(energyShortfall)} EN)`}
    </ActionButton>
  );
}

/** Action dock for the Spaceport hub: leave the port, or carry on along the plotted route. */
export function SpaceportWelcomeActionDock({
  routeSummary,
  onUndock,
  onContinueRoute,
}: SpaceportWelcomeActionDockProps) {
  const undock = (
    <ActionButton variant="default" className="w-full" onClick={onUndock}>
      <RotateCcw className="mr-2 h-4 w-4" /> Undock to System Orbit
    </ActionButton>
  );
  if (!continueRouteCTA(routeSummary).hasRoute) {
    return (
      <ActionDockGrid>
        <DockFullWidth>{undock}</DockFullWidth>
      </ActionDockGrid>
    );
  }
  return (
    <ActionDockGrid>
      <DockBack>
        <ContinueRouteButton routeSummary={routeSummary} onContinueRoute={onContinueRoute} />
      </DockBack>
      {undock}
    </ActionDockGrid>
  );
}

const positive = (count: number | undefined): count is number => (count ?? 0) > 0;

function codexBadge(count: number | undefined): string | undefined {
  return positive(count) ? `★ ${count} for Codex` : undefined;
}

function jobsBadge(count: number | undefined): string | undefined {
  return positive(count) ? `${count} new` : undefined;
}

function marketLabel(count: number | undefined): string {
  return positive(count) ? `Enter Spaceport Market, ${count} for Codex` : 'Enter Spaceport Market';
}

/** The freighter docked at this port that a breach can take over. */
export interface HackBotTileProps {
  readonly botName: string;
  readonly costCredits: number;
  readonly affordable: boolean;
  /** A breach of this freighter has already failed. */
  readonly retry: boolean;
  readonly onBreach: () => void;
}

function HackBotTile({ tile }: { readonly tile?: HackBotTileProps }) {
  if (tile === undefined) return null;
  const { botName, costCredits, affordable, retry, onBreach } = tile;
  const cost = `${String(costCredits)} cr`;
  return (
    <HubTile
      icon={<Bot className="h-4 w-4" />}
      label="Hack Bot"
      badge={retry ? `Retry · ${cost}` : cost}
      ariaLabel={`Hack Bot. Breach ${botName} with Password Haxr for ${String(costCredits)} credits.`}
      disabled={!affordable}
      onPress={onBreach}
    />
  );
}

export interface SpaceportHubTilesProps {
  badges?: PortHubBadges;
  /** Present while an unhacked freighter is docked here: the tile starts its breach. */
  hackBot?: HackBotTileProps;
  probeLaunch?: ProbeLaunchView;
  onEnterMarket?: () => void;
  onOpenJobBoard?: () => void;
  onOpenBank?: () => void;
  onOpenStarMap?: () => void;
  onPlayCargoSnag?: () => void;
}

/** The hub's tile grid; the Probe bay tile opens the Launch Probe control in place. */
export function SpaceportHubTiles({
  badges,
  probeLaunch,
  hackBot,
  onEnterMarket,
  onOpenJobBoard,
  onOpenBank,
  onOpenStarMap,
  onPlayCargoSnag,
}: SpaceportHubTilesProps) {
  const [bayOpen, setBayOpen] = useState(false);
  const loanCount = badges?.activeLoanCount ?? 0;
  return (
    <div className="w-full space-y-2" data-testid="spaceport-hub-tiles">
      <div className="grid w-full grid-cols-2 gap-2">
        <HubTile
          icon={<Store className="h-4 w-4" />}
          label="Market"
          badge={codexBadge(badges?.codexCount)}
          ariaLabel={marketLabel(badges?.codexCount)}
          onPress={onEnterMarket}
        />
        <HubTile
          icon={<ClipboardList className="h-4 w-4" />}
          label="Job Board"
          badge={jobsBadge(badges?.newContractCount)}
          onPress={onOpenJobBoard}
        />
        <HubTile
          icon={<Landmark className="h-4 w-4" />}
          label="Bank"
          badge={loanCount > 0 ? `${loanCount} active` : undefined}
          ariaLabel="Open Spaceport Bank. Take a loan or review your borrowing."
          onPress={onOpenBank}
        />
        <HubTile
          icon={<Map className="h-4 w-4" />}
          label="Star Map"
          ariaLabel="Open Star Map"
          onPress={onOpenStarMap}
        />
        <HubTile
          icon={<Package className="h-4 w-4" />}
          label="Cargo Snag"
          ariaLabel="Play Cargo Snag. Match an element triplet to win 1 unit of that cargo."
          critical
          onPress={onPlayCargoSnag}
        />
        <HackBotTile tile={hackBot} />
        {probeLaunch ? (
          <HubTile
            icon={<Radar className="h-4 w-4" />}
            label="Probe Bay"
            badge={`In flight: ${probeLaunch.activeCount}`}
            expanded={bayOpen}
            onPress={() => setBayOpen((open) => !open)}
          />
        ) : null}
      </div>
      {probeLaunch && bayOpen ? <ProbeLaunchPanel {...probeLaunch} defaultOpen /> : null}
    </div>
  );
}

export interface SpaceportWelcomeScreenProps extends SpaceportHubTilesProps {
  /** Active contracts with delivery status; those due here render as Deliver cards on top. */
  deliveries?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  onCompleteContract?: (contractId: string) => void;
}

/**
 * SpaceportWelcomeScreen — arrival at a Spaceport (SPACEPORT_WELCOME): ready deliveries
 * first, then the hub tiles. The sheet that holds it titles the port, and leaving the port lives
 * in SpaceportWelcomeActionDock.
 */
export function SpaceportWelcomeScreen({
  deliveries = [],
  nameOf = (id) => id,
  onCompleteContract,
  ...tiles
}: SpaceportWelcomeScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      {onCompleteContract ? (
        <ReadyDeliveryList items={deliveries} nameOf={nameOf} onComplete={onCompleteContract} />
      ) : null}
      <SpaceportHubTiles {...tiles} />
    </div>
  );
}

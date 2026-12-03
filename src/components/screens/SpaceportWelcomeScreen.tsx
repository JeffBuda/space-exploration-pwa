import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Store, RotateCcw, ArrowRight, Shield } from 'lucide-react';
import type { RouteSummary } from '@/engine/mapTypes';

const SPACEPORT_HIGHLIGHTS = [
  'Local Market Active',
  'Competitive Bid/Ask Spreads',
  'Refuel: +100 EN (Free)',
];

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

function SpaceportHighlights() {
  return (
    <div className="w-full space-y-1 rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs font-medium text-secondary-foreground">Economy Highlights</p>
      {SPACEPORT_HIGHLIGHTS.map((h) => (
        <div key={h} className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="text-primary">•</span> {h}
        </div>
      ))}
    </div>
  );
}

function SpaceportSummary({
  credits,
  energy,
  maxEnergy,
  cargoCount,
}: {
  credits: number;
  energy: number;
  maxEnergy: number;
  cargoCount: number;
}) {
  return (
    <div className="w-full space-y-1 rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs font-medium text-secondary-foreground">Summary</p>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Credits</span>
        <span className="font-mono font-bold">{credits.toLocaleString()} CR</span>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Energy</span>
        <span className="font-mono font-bold">
          {energy} / {maxEnergy} EN
        </span>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Cargo Units</span>
        <span className="font-mono font-bold">{cargoCount}</span>
      </div>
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

interface SpaceportWelcomeScreenBodyProps {
  systemName?: string;
  credits?: number;
  energy?: number;
  maxEnergy?: number;
  cargoCount?: number;
}

/**
 * SpaceportWelcomeScreenBody — scrollable middle content for the spaceport
 * welcome screen. Port greeting, highlights, and Credits / Energy / Cargo
 * summary. State-change buttons live in SpaceportWelcomeScreenActionDock.
 */
export function SpaceportWelcomeScreenBody({
  systemName = 'Spaceport',
  credits = 0,
  energy = 0,
  maxEnergy = 0,
  cargoCount = 0,
}: SpaceportWelcomeScreenBodyProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <SpaceportHeader systemName={systemName} />
      <SpaceportHighlights />
      <SpaceportSummary
        credits={credits}
        energy={energy}
        maxEnergy={maxEnergy}
        cargoCount={cargoCount}
      />
    </div>
  );
}

interface SpaceportWelcomeScreenActionDockProps {
  routeSummary?: RouteSummary;
  onEnterMarket?: () => void;
  onUndock?: () => void;
  onContinueRoute?: () => void;
}

/**
 * SpaceportWelcomeScreenActionDock — state-change action bar for the spaceport
 * welcome screen. Primary: Enter Spaceport Market. Secondary: Continue Route
 * (when active) and Undock to System Orbit.
 */
export function SpaceportWelcomeScreenActionDock({
  routeSummary,
  onEnterMarket,
  onUndock,
  onContinueRoute,
}: SpaceportWelcomeScreenActionDockProps) {
  const cta = continueRouteCTA(routeSummary);

  return (
    <div className="flex w-full flex-col gap-2">
      <ActionButton
        variant="default"
        className="min-h-[48px] w-full min-w-[44px]"
        onClick={onEnterMarket}
      >
        <Store className="mr-2 h-4 w-4" /> Enter Spaceport Market
      </ActionButton>
      {cta.hasRoute && onContinueRoute && (
        <ActionButton
          variant="secondary"
          className="min-h-[48px] w-full min-w-[44px]"
          disabled={!cta.canAfford}
          onClick={onContinueRoute}
        >
          <ArrowRight className="mr-2 h-4 w-4" />
          {cta.canAfford
            ? `Continue Route → ${cta.firstLeg?.toNodeName ?? 'Next'} (${cta.firstLeg?.energyCost ?? 0} EN)`
            : `Insufficient Energy (Need ${cta.energyShortfall} EN)`}
        </ActionButton>
      )}
      {onUndock && (
        <ActionButton
          variant="secondary"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onUndock}
        >
          <RotateCcw className="mr-2 h-4 w-4" /> Undock to System Orbit
        </ActionButton>
      )}
    </div>
  );
}

export { SpaceportWelcomeScreenBody as SpaceportWelcomeScreen };

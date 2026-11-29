import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Store, RotateCcw, ArrowRight, Shield } from 'lucide-react';
import type { StarSystem } from '@/lib/game';

export interface SpaceportWelcomeScreenProps {
  system?: StarSystem;
  credits?: number;
  cargoCount?: number;
  cargoHold?: { symbol: string; quantity: number }[];
  discoveredCount?: number;
  routeSummary?: { legs: { toNodeName: string; energyCost: number }[] };
  onEnterMarket?: () => void;
  onUndock?: () => void;
  onContinueRoute?: () => void;
}

const SPACEPORT_HIGHLIGHTS = [
  'Local Market Active',
  'Competitive Bid/Ask Spreads',
  'Refuel: +100 EN (Free)',
];

function SpaceportHeader({ system }: { system: StarSystem }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
        <Store className="h-6 w-6 text-primary" />
      </div>
      <h2 className="text-lg font-bold text-foreground">{system?.name ?? 'Spaceport'} Spaceport</h2>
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

function SpaceportSummary({ credits, cargoCount }: { credits: number; cargoCount: number }) {
  return (
    <div className="w-full space-y-1 rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs font-medium text-secondary-foreground">Summary</p>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Credits</span>
        <span className="font-mono font-bold">{credits.toLocaleString()} CR</span>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Cargo Units</span>
        <span className="font-mono font-bold">{cargoCount}</span>
      </div>
    </div>
  );
}

function SpaceportActions({
  hasRoute,
  onEnterMarket,
  onUndock,
  onContinueRoute,
  routeSummary,
}: {
  hasRoute: boolean;
  onEnterMarket?: () => void;
  onUndock?: () => void;
  onContinueRoute?: () => void;
  routeSummary?: { legs: { toNodeName: string; energyCost: number }[] };
}) {
  return (
    <div className="w-full space-y-2">
      <ActionButton variant="default" className="w-full" onClick={onEnterMarket}>
        <Store className="mr-2 h-4 w-4" /> Enter Spaceport Market
      </ActionButton>
      <ActionButton variant="secondary" className="w-full" onClick={onUndock}>
        <RotateCcw className="mr-2 h-4 w-4" /> Undock to System Orbit
      </ActionButton>
      {hasRoute && (
        <ActionButton variant="default" className="w-full" onClick={onContinueRoute}>
          <ArrowRight className="mr-2 h-4 w-4" />
          Continue Route → {routeSummary?.legs[0].toNodeName ?? 'Next'} (
          {routeSummary?.legs[0].energyCost ?? 0} EN)
        </ActionButton>
      )}
    </div>
  );
}

/**
 * SpaceportWelcomeScreen — arrival at a Spaceport (SPACEPORT_WELCOME).
 * Greeting, economy highlights, Credits/Cargo summary, Enter Market,
 * Undock to System Orbit, Continue Route when queued legs remain.
 */
export function SpaceportWelcomeScreen({
  system,
  credits = 0,
  cargoCount = 0,
  cargoHold,
  discoveredCount,
  routeSummary,
  onEnterMarket,
  onUndock,
  onContinueRoute,
}: SpaceportWelcomeScreenProps) {
  void cargoHold;
  void discoveredCount;
  const resolvedSystem = system ?? ({ name: 'Spaceport' } as StarSystem);
  const hasRoute = (routeSummary?.legs.length ?? 0) > 0;

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <SpaceportHeader system={resolvedSystem} />
      <SpaceportHighlights />
      <SpaceportSummary credits={credits} cargoCount={cargoCount} />
      <SpaceportActions
        hasRoute={hasRoute}
        routeSummary={routeSummary}
        onEnterMarket={onEnterMarket}
        onUndock={onUndock}
        onContinueRoute={onContinueRoute}
      />
    </div>
  );
}

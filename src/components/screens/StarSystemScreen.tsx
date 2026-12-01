import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Globe, Shield, ShieldAlert, Store, ArrowRight, ScanLine } from 'lucide-react';
import { RARITY_CYCLE_DURATIONS, type StarSystem, type CelestialBody } from '@/lib/game';
import { getStarNode } from '@/lib/starmap';
import type { RouteSummary } from '@/engine/mapTypes';

const SOL_BODIES: CelestialBody[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    type: 'planet',
    safety: 'unsafe',
    preScanHints: ['Fe', 'Si', 'Mg'],
    scanned: false,
    minableElements: [],
    landingDuration: 30,
  },
  {
    id: 'venus',
    name: 'Venus',
    type: 'planet',
    safety: 'unsafe',
    preScanHints: ['C', 'S', 'Fe'],
    scanned: false,
    minableElements: [],
    landingDuration: 45,
  },
  {
    id: 'earth',
    name: 'Earth',
    type: 'planet',
    safety: 'safe',
    preScanHints: ['H', 'O', 'Fe', 'Si', 'Al'],
    scanned: false,
    minableElements: [
      { symbol: 'H', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'O', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Fe', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Si', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Al', extractionDuration: RARITY_CYCLE_DURATIONS.common },
    ],
    landingDuration: 20,
  },
  {
    id: 'moon',
    name: 'Moon',
    type: 'moon',
    safety: 'safe',
    preScanHints: ['Si', 'Fe', 'Al', 'Ca', 'Ti'],
    scanned: false,
    minableElements: [
      { symbol: 'Si', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Fe', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Al', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Ca', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Ti', extractionDuration: RARITY_CYCLE_DURATIONS.rare },
    ],
    landingDuration: 10,
  },
  {
    id: 'mars',
    name: 'Mars',
    type: 'planet',
    safety: 'safe',
    preScanHints: ['Fe', 'Si', 'Mg', 'Al', 'Ca'],
    scanned: false,
    minableElements: [
      { symbol: 'Fe', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Si', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Mg', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Al', extractionDuration: RARITY_CYCLE_DURATIONS.common },
      { symbol: 'Ca', extractionDuration: RARITY_CYCLE_DURATIONS.common },
    ],
    landingDuration: 20,
  },
];

interface StarSystemScreenProps {
  /** Current star system */
  system?: StarSystem;
  /** Active route summary for "Continue Route" button */
  routeSummary?: RouteSummary;
  onSelectBody?: (body: CelestialBody) => void;
  onOpenSpaceport?: () => void;
  onContinueRoute?: () => void;
}

function SafetyBadge({ safety }: { safety: 'safe' | 'unsafe' }) {
  if (safety === 'unsafe') {
    return (
      <StatusBadge tone="destructive" compact>
        <ShieldAlert className="h-3 w-3" /> Unsafe
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="active" compact>
      <Shield className="h-3 w-3" /> Safe
    </StatusBadge>
  );
}

function BodyCard({
  body,
  onSelect,
}: {
  body: CelestialBody;
  onSelect?: (b: CelestialBody) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(body)}
      className="flex w-full items-center justify-between rounded-lg border border-border bg-muted/30 p-2.5 text-xs transition-colors hover:bg-muted/50"
    >
      <div className="flex items-center gap-2">
        <Globe className="h-4 w-4 text-muted-foreground" />
        <div>
          <div className="font-semibold text-foreground">{body.name}</div>
          <div className="text-[10px] text-muted-foreground">
            {body.type} · {body.preScanHints.join(', ') || 'No hints'}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {body.safety === 'safe' ? (
          <StatusBadge tone="active" compact>
            <Shield className="h-3 w-3" /> Safe
          </StatusBadge>
        ) : (
          <StatusBadge tone="destructive" compact>
            <ShieldAlert className="h-3 w-3" /> Unsafe
          </StatusBadge>
        )}
        <ScanLine className="h-4 w-4 text-muted-foreground" />
      </div>
    </button>
  );
}

function SolDefaultSystem(): StarSystem {
  const node = getStarNode('sol');
  return {
    id: 'sol',
    name: 'Sol',
    x: node?.x ?? 0,
    y: node?.y ?? 0,
    tier: 1,
    bodies: SOL_BODIES,
    hasSpaceport: true,
    spaceportPrices: {},
    discovered: true,
  };
}

function StarSystemActions({
  resolvedSystem,
  routeSummary,
  onOpenSpaceport,
  onContinueRoute,
}: {
  resolvedSystem: StarSystem;
  routeSummary?: RouteSummary;
  onOpenSpaceport?: () => void;
  onContinueRoute?: () => void;
}) {
  const hasRoute = (routeSummary?.legs.length ?? 0) > 0;
  return (
    <div className="flex w-full gap-2">
      {resolvedSystem.hasSpaceport && (
        <ActionButton variant="secondary" className="flex-1" onClick={onOpenSpaceport}>
          <Store className="mr-2 h-4 w-4" /> Spaceport
        </ActionButton>
      )}
      {hasRoute && (
        <ActionButton variant="default" className="flex-1" onClick={onContinueRoute}>
          <ArrowRight className="mr-2 h-4 w-4" />
          Continue Route → {routeSummary?.legs[0].toNodeName ?? 'Next'} (
          {routeSummary?.legs[0].energyCost ?? 0} EN)
        </ActionButton>
      )}
    </div>
  );
}

/**
 * StarSystemScreen — orbital hub at a star system (STAR_SYSTEM_HUB).
 * Shows system safety badge, celestial bodies with pre-scan spectral hints,
 * Select Body, Open Spaceport Market (~10% of systems), and Continue Route
 * CTA when queued legs remain.
 */
export function StarSystemScreen({
  system,
  routeSummary,
  onSelectBody,
  onOpenSpaceport,
  onContinueRoute,
}: StarSystemScreenProps) {
  const resolvedSystem = system ?? SolDefaultSystem();

  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex items-center gap-2 text-center">
        <SafetyBadge safety={resolvedSystem.hasSpaceport ? 'safe' : 'safe'} />
        <h2 className="text-lg font-bold text-foreground">{resolvedSystem.name}</h2>
      </div>
      <div className="grid w-full gap-1.5">
        {resolvedSystem.bodies.map((body) => (
          <BodyCard key={body.id} body={body} onSelect={onSelectBody} />
        ))}
      </div>
      <StarSystemActions
        resolvedSystem={resolvedSystem}
        routeSummary={routeSummary}
        onOpenSpaceport={onOpenSpaceport}
        onContinueRoute={onContinueRoute}
      />
    </div>
  );
}

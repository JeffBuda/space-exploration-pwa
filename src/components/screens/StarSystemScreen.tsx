import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Globe, Shield, ShieldAlert, Store, ArrowRight, ScanLine } from 'lucide-react';
import type { CelestialBody } from '@/lib/game';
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
    minableElements: [],
    landingDuration: 20,
  },
  {
    id: 'moon',
    name: 'Moon',
    type: 'moon',
    safety: 'safe',
    preScanHints: ['Si', 'Fe', 'Al', 'Ca', 'Ti'],
    scanned: false,
    minableElements: [],
    landingDuration: 10,
  },
  {
    id: 'mars',
    name: 'Mars',
    type: 'planet',
    safety: 'safe',
    preScanHints: ['Fe', 'Si', 'Mg', 'Al', 'Ca'],
    scanned: false,
    minableElements: [],
    landingDuration: 20,
  },
];

interface StarSystemScreenProps {
  /** Current star system name */
  systemName?: string;
  /** Current system safety classification */
  systemSafety?: 'Safe' | 'Unsafe';
  /** Whether the current system hosts a Spaceport */
  hasSpaceport?: boolean;
  /** Active route summary for the "Continue Route" CTA */
  routeSummary?: RouteSummary;
  onSelectBody?: (body: CelestialBody) => void;
  onOpenSpaceport?: () => void;
  onContinueRoute?: () => void;
}

function SafetyBadge({ safety }: { safety: 'Safe' | 'Unsafe' }) {
  if (safety === 'Unsafe') {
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
    <ActionButton
      variant="secondary"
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
    </ActionButton>
  );
}

function StarSystemActions({
  hasSpaceport,
  routeSummary,
  onOpenSpaceport,
  onContinueRoute,
}: {
  hasSpaceport: boolean;
  routeSummary?: RouteSummary;
  onOpenSpaceport?: () => void;
  onContinueRoute?: () => void;
}) {
  const firstLeg = routeSummary?.legs[0];
  const hasRoute = !!firstLeg;
  const canAfford = routeSummary?.canAfford ?? false;
  return (
    <div className="flex w-full gap-2">
      {hasSpaceport && (
        <ActionButton variant="secondary" className="flex-1" onClick={onOpenSpaceport}>
          <Store className="mr-2 h-4 w-4" /> Spaceport
        </ActionButton>
      )}
      {hasRoute && (
        <ActionButton
          variant="default"
          className="flex-1"
          disabled={!canAfford}
          onClick={onContinueRoute}
        >
          <ArrowRight className="mr-2 h-4 w-4" />
          {canAfford
            ? `Continue Route → ${firstLeg.toNodeName} (${firstLeg.energyCost} EN)`
            : `Insufficient Energy (Need ${routeSummary.energyShortfall} EN)`}
        </ActionButton>
      )}
    </div>
  );
}

/**
 * StarSystemScreen — orbital hub at a star system (STAR_SYSTEM_HUB).
 * Shows system name + safety badge, celestial bodies with pre-scan spectral
 * resource hints, Select Body per body, Enter Spaceport (when the system has
 * one), and a contextual Continue Route CTA when queued legs remain.
 */
export function StarSystemScreen({
  systemName = 'Sol',
  systemSafety = 'Safe',
  hasSpaceport = false,
  routeSummary,
  onSelectBody,
  onOpenSpaceport,
  onContinueRoute,
}: StarSystemScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex items-center gap-2 text-center">
        <SafetyBadge safety={systemSafety} />
        <h2 className="text-lg font-bold text-foreground">{systemName}</h2>
      </div>
      <div className="grid w-full gap-1.5">
        {SOL_BODIES.map((body) => (
          <BodyCard key={body.id} body={body} onSelect={onSelectBody} />
        ))}
      </div>
      <StarSystemActions
        hasSpaceport={hasSpaceport}
        routeSummary={routeSummary}
        onOpenSpaceport={onOpenSpaceport}
        onContinueRoute={onContinueRoute}
      />
    </div>
  );
}

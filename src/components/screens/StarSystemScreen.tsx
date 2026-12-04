import { TopHudBar } from '@/components/game/TopHudBar';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Globe, Shield, ShieldAlert, Store, ArrowRight, ScanLine } from 'lucide-react';
import { SOL_BODIES, type CelestialBody } from '@/lib/game';
import type { RouteSummary } from '@/engine/mapTypes';

interface StarSystemScreenProps {
  /** Screen heading: simple system name (e.g. "Sol") */
  systemName: string;
  /** HUD bar: contextual screen name (e.g. "Star System Hub") */
  hudSystemName: string;
  /** HUD bar: current credits */
  credits: number;
  /** HUD bar: current energy */
  energy: number;
  /** Current system safety classification */
  systemSafety?: 'Safe' | 'Unsafe';
  /** Whether the current system hosts a Spaceport */
  hasSpaceport?: boolean;
  /** Celestial bodies in the current system (defaults to the Sol starter set). */
  bodies?: readonly CelestialBody[];
  /** Active route summary for the "Continue Route" CTA */
  routeSummary?: RouteSummary;
  onSelectBody?: (body: CelestialBody) => void;
  onOpenSpaceport?: () => void;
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

function StarSystemActionsContent({
  hasSpaceport,
  onOpenSpaceport,
}: {
  hasSpaceport: boolean;
  onOpenSpaceport?: () => void;
}) {
  return (
    <div className="flex w-full gap-2">
      {hasSpaceport && (
        <ActionButton variant="secondary" className="flex-1" onClick={onOpenSpaceport}>
          <Store className="mr-2 h-4 w-4" /> Spaceport
        </ActionButton>
      )}
    </div>
  );
}

export interface StarSystemActionDockProps {
  /** Whether the current system hosts a Spaceport. */
  hasSpaceport: boolean;
  /** Active route summary for the "Continue Route" CTA. */
  routeSummary?: RouteSummary;
  /** Fired when the player taps Enter Spaceport. */
  onOpenSpaceport?: () => void;
  /** Fired when the player taps Continue Route. */
  onContinueRoute?: () => void;
}

/**
 * StarSystemActionDock — state-change action bar for star system hub.
 * Renders: Spaceport (if available), Continue Route (if route exists).
 */
export function StarSystemActionDock({
  hasSpaceport,
  routeSummary,
  onOpenSpaceport,
  onContinueRoute,
}: StarSystemActionDockProps) {
  const firstLeg = routeSummary?.legs[0];
  const hasRoute = !!firstLeg;
  const canAfford = routeSummary?.canAfford ?? false;
  return (
    <div className="flex w-full flex-col gap-2">
      {hasSpaceport && onOpenSpaceport && (
        <ActionButton
          variant="secondary"
          className="min-h-[48px] w-full min-w-[44px]"
          onClick={onOpenSpaceport}
        >
          <Store className="mr-2 h-4 w-4" /> Spaceport
        </ActionButton>
      )}
      {hasRoute && onContinueRoute && (
        <ActionButton
          variant="default"
          className="min-h-[48px] w-full min-w-[44px]"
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
 * resource hints, Select Body per body.
 * CTA buttons (Spaceport, Continue Route) are rendered via the Screen's actionDock prop.
 */
export function StarSystemScreen({
  systemName = 'Sol',
  hudSystemName = 'Star System Hub',
  credits = 0,
  energy = 0,
  systemSafety = 'Safe',
  hasSpaceport = false,
  bodies = SOL_BODIES,
  routeSummary,
  onSelectBody,
  onOpenSpaceport,
}: StarSystemScreenProps) {
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4 pt-14">
      <TopHudBar systemName={hudSystemName} credits={credits} energy={energy} />
      <div className="flex items-center gap-2 text-center">
        <SafetyBadge safety={systemSafety} />
        <h2 className="text-lg font-bold text-foreground">{systemName}</h2>
      </div>
      <div className="grid w-full gap-1.5">
        {bodies.map((body) => (
          <BodyCard key={body.id} body={body} onSelect={onSelectBody} />
        ))}
      </div>
      <StarSystemActionsContent hasSpaceport={hasSpaceport} onOpenSpaceport={onOpenSpaceport} />
    </div>
  );
}

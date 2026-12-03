import { useState, type ReactNode } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { Globe, Shield, ShieldAlert, Store, ArrowRight, Map, ScanLine } from 'lucide-react';
import { SOL_BODIES, type CelestialBody } from '@/lib/game';
import type { RouteSummary } from '@/engine/mapTypes';
import { isControlEnabled } from '@/lib/featureFlags';

const noop = () => {};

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

interface StarSystemScreenBodyProps {
  systemName?: string;
  systemSafety?: 'Safe' | 'Unsafe';
  onSelectBody?: (body: CelestialBody) => void;
}

/**
 * StarSystemScreenBody — scrollable middle content for the star system hub.
 * Read-only system info and the per-body Select Body input. State-change
 * buttons live in StarSystemScreenActionDock.
 */
export function StarSystemScreenBody({
  systemName = 'Sol',
  systemSafety = 'Safe',
  onSelectBody,
}: StarSystemScreenBodyProps) {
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
    </div>
  );
}

// ── Action dock buttons (single-purpose, low complexity) ──────────────────

function continueRouteAffordableLabel(firstLeg?: {
  toNodeName?: string;
  energyCost?: number;
}): string {
  const toNodeName = firstLeg?.toNodeName ?? 'Next';
  const energyCost = firstLeg?.energyCost ?? 0;
  return `Continue Route → ${toNodeName} (${energyCost} EN)`;
}

function continueRouteUnaffordableLabel(routeSummary?: RouteSummary): string {
  const shortfall = routeSummary?.energyShortfall ?? 0;
  return `Insufficient Energy (Need ${shortfall} EN)`;
}

function ContinueRouteButton({
  routeSummary,
  onContinueRoute,
}: {
  routeSummary?: RouteSummary;
  onContinueRoute?: () => void;
}) {
  const canAfford = routeSummary?.canAfford ?? false;
  const disabled = !canAfford || !onContinueRoute;
  return (
    <ActionButton
      variant="default"
      className="min-h-[48px] min-w-[44px] flex-1"
      disabled={disabled}
      onClick={onContinueRoute ?? noop}
    >
      <ArrowRight className="mr-2 h-4 w-4" />
      {canAfford
        ? continueRouteAffordableLabel(routeSummary?.legs[0])
        : continueRouteUnaffordableLabel(routeSummary)}
    </ActionButton>
  );
}

function EnterSpaceportButton({ onOpenSpaceport }: { onOpenSpaceport?: () => void }) {
  return (
    <ActionButton
      variant="default"
      className="min-h-[48px] min-w-[44px] flex-1"
      disabled={!onOpenSpaceport}
      onClick={onOpenSpaceport ?? (() => {})}
    >
      <Store className="mr-2 h-4 w-4" /> Enter Spaceport
    </ActionButton>
  );
}

function OrbitSelectedBodyButton({
  onSelectBody,
  selectedBodyId,
  setSelectedBodyId,
}: {
  onSelectBody?: (body: CelestialBody) => void;
  selectedBodyId: string | null;
  setSelectedBodyId: (id: string | null) => void;
}) {
  const handleOrbit = () => {
    const bodyId = selectedBodyId ?? SOL_BODIES[0]?.id ?? '';
    const body = SOL_BODIES.find((b) => b.id === bodyId);
    if (!body || !onSelectBody) return;
    onSelectBody(body);
    setSelectedBodyId(null);
  };
  return (
    <ActionButton
      variant="default"
      className="min-h-[48px] min-w-[44px] flex-1"
      disabled={!onSelectBody}
      onClick={handleOrbit}
    >
      <Map className="mr-2 h-4 w-4" /> Orbit Selected Body
    </ActionButton>
  );
}

function OpenStarMapButton({ onOpenStarMap }: { onOpenStarMap?: () => void }) {
  return (
    <ActionButton
      variant="secondary"
      className="min-h-[48px] min-w-[44px] flex-1"
      disabled={!onOpenStarMap}
      onClick={onOpenStarMap ?? (() => {})}
    >
      <Map className="mr-2 h-4 w-4" /> Open Star Map
    </ActionButton>
  );
}

function SelectEarthToggle({
  onSelectBody,
  selectedBodyId,
  setSelectedBodyId,
}: {
  onSelectBody?: (body: CelestialBody) => void;
  selectedBodyId: string | null;
  setSelectedBodyId: (id: string | null) => void;
}) {
  return (
    <ActionButton
      variant="outline"
      className="min-h-[48px] min-w-[44px] flex-1"
      disabled={!onSelectBody || !selectedBodyId}
      onClick={() => setSelectedBodyId(selectedBodyId ? null : 'earth')}
    >
      {selectedBodyId ? 'Cancel Orbit' : 'Select Earth'}
    </ActionButton>
  );
}

function PrimaryDockButton({
  hasRoute,
  hasSpaceport,
  routeSummary,
  onOpenSpaceport,
  onContinueRoute,
  onSelectBody,
  selectedBodyId,
  setSelectedBodyId,
}: {
  hasRoute: boolean;
  hasSpaceport: boolean;
  routeSummary?: RouteSummary;
  onOpenSpaceport?: () => void;
  onContinueRoute?: () => void;
  onSelectBody?: (body: CelestialBody) => void;
  selectedBodyId: string | null;
  setSelectedBodyId: (id: string | null) => void;
}) {
  if (hasRoute && onContinueRoute) {
    return <ContinueRouteButton routeSummary={routeSummary} onContinueRoute={onContinueRoute} />;
  }
  if (hasSpaceport && onOpenSpaceport) {
    return <EnterSpaceportButton onOpenSpaceport={onOpenSpaceport} />;
  }
  return (
    <OrbitSelectedBodyButton
      onSelectBody={onSelectBody}
      selectedBodyId={selectedBodyId}
      setSelectedBodyId={setSelectedBodyId}
    />
  );
}

function SecondaryDockButtons({
  hasRoute,
  hasSpaceport,
  onOpenSpaceport,
  onOpenStarMap,
}: {
  hasRoute: boolean;
  hasSpaceport: boolean;
  onOpenSpaceport?: () => void;
  onOpenStarMap?: () => void;
}) {
  return (
    <>
      {hasRoute && hasSpaceport && onOpenSpaceport && (
        <EnterSpaceportButton onOpenSpaceport={onOpenSpaceport} />
      )}
      {!hasRoute && onOpenStarMap && <OpenStarMapButton onOpenStarMap={onOpenStarMap} />}
    </>
  );
}

interface StarSystemScreenActionDockProps {
  hasSpaceport: boolean;
  routeSummary?: RouteSummary;
  onOpenSpaceport?: () => void;
  onOpenStarMap?: () => void;
  onContinueRoute?: () => void;
  onSelectBody?: (body: CelestialBody) => void;
  showWipFeatures: boolean;
}

/**
 * StarSystemScreenActionDock — state-change action bar for the star system hub.
 * Primary: Continue Route (route active) → Enter Spaceport (spaceport, no
 * route) → Orbit Selected Body. Secondary: Enter Spaceport (route active) /
 * Open Star Map.
 */
export function StarSystemScreenActionDock({
  hasSpaceport,
  routeSummary,
  onOpenSpaceport,
  onOpenStarMap,
  onContinueRoute,
  onSelectBody,
  showWipFeatures,
}: StarSystemScreenActionDockProps) {
  const [selectedBodyId, setSelectedBodyId] = useState<string | null>(null);
  const firstLeg = routeSummary?.legs[0];
  const hasRoute = !!firstLeg;

  return (
    <div className="flex w-full flex-wrap gap-2">
      <PrimaryDockButton
        hasRoute={hasRoute}
        hasSpaceport={hasSpaceport}
        routeSummary={routeSummary}
        onOpenSpaceport={onOpenSpaceport}
        onContinueRoute={onContinueRoute}
        onSelectBody={onSelectBody}
        selectedBodyId={selectedBodyId}
        setSelectedBodyId={setSelectedBodyId}
      />
      <SecondaryDockButtons
        hasRoute={hasRoute}
        hasSpaceport={hasSpaceport}
        onOpenSpaceport={onOpenSpaceport}
        onOpenStarMap={onOpenStarMap}
      />
      {isControlEnabled('star-system.select-body', showWipFeatures) && onSelectBody && (
        <SelectEarthToggle
          onSelectBody={onSelectBody}
          selectedBodyId={selectedBodyId}
          setSelectedBodyId={setSelectedBodyId}
        />
      )}
    </div>
  );
}

export { StarSystemScreenBody as StarSystemScreen };

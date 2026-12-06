import { useState } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ActionButton } from '@/components/elements/ActionButton';
import { PillGroup } from '@/components/elements/InputControls';
import { StarSystemOrbitView } from '@/components/screens/StarSystemOrbitView';
import {
  Globe,
  Shield,
  ShieldAlert,
  Store,
  ArrowRight,
  ArrowLeft,
  ScanLine,
  Map,
} from 'lucide-react';
import { SOL_BODIES, type CelestialBody } from '@/lib/game';
import type { RouteSummary } from '@/engine/mapTypes';
import { ReadyDeliveryList } from '@/components/contracts/ReadyDeliveryList';
import type { DeliveryItem, SystemNameResolver } from '@/lib/contractView';
import { ProbeSection, type ProbeSectionProps } from '@/components/probes/ProbeSection';

interface StarSystemScreenProps {
  /** Screen heading: simple system name (e.g. "Sol") */
  systemName: string;
  /** Stable system id; with `originalSeed` it seeds the host star colour in Orbit View. */
  systemId?: string;
  /** World seed, for deterministic Orbit View visuals (star colour, orbit angles). */
  originalSeed?: string;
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
  /** Active contracts with delivery status; those due here render as Complete Delivery cards. */
  deliveries?: readonly DeliveryItem[];
  nameOf?: SystemNameResolver;
  onCompleteContract?: (contractId: string) => void;
  /** Launch Probe control; hidden when omitted. */
  probeLaunch?: ProbeSectionProps['launch'];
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

export interface StarSystemActionDockProps {
  /** Whether the current system hosts a Spaceport. */
  hasSpaceport: boolean;
  /** Active route summary for the "Continue Route" CTA. */
  routeSummary?: RouteSummary;
  /** Fired when the player taps Back to Spaceport. */
  onOpenSpaceport?: () => void;
  /** Fired when the player taps Continue Route. */
  onContinueRoute?: () => void;
  /** Fired when the player taps Open Star Chart (opens the drawer's Nav tab). */
  onOpenStarChart?: () => void;
}

const DOCK_BUTTON_CLASS = 'min-h-[48px] w-full min-w-[44px]';

function ContinueRouteButton({
  summary,
  onContinueRoute,
}: {
  summary: RouteSummary;
  onContinueRoute: () => void;
}) {
  const firstLeg = summary.legs[0];
  if (!firstLeg) return null;
  return (
    <ActionButton
      variant="default"
      className={DOCK_BUTTON_CLASS}
      disabled={!summary.canAfford}
      onClick={onContinueRoute}
    >
      <ArrowRight className="mr-2 h-4 w-4" />
      {summary.canAfford
        ? `Continue Route → ${firstLeg.toNodeName} (${firstLeg.energyCost} EN)`
        : `Insufficient Energy (Need ${summary.energyShortfall} EN)`}
    </ActionButton>
  );
}

function StarChartButton({ primary, onClick }: { primary: boolean; onClick: () => void }) {
  return (
    <ActionButton
      variant={primary ? 'default' : 'secondary'}
      className={DOCK_BUTTON_CLASS}
      onClick={onClick}
    >
      <Map className="mr-2 h-4 w-4" /> Open Star Chart
    </ActionButton>
  );
}

function BackToSpaceportButton({ onClick }: { onClick: () => void }) {
  return (
    <ActionButton variant="secondary" className={DOCK_BUTTON_CLASS} onClick={onClick}>
      <ArrowLeft className="mr-2 h-4 w-4" />
      <Store className="mr-2 h-4 w-4" /> Back to Spaceport
    </ActionButton>
  );
}

/**
 * StarSystemActionDock — state-change action bar for the star system hub, so the
 * player is never stuck here. Stack, primary first:
 *  - Continue Route (when a route is plotted), else Open Star Chart (plan one)
 *  - Open Star Chart (secondary, when a route is already plotted)
 *  - Back to Spaceport (secondary, only at systems that have one)
 */
export function StarSystemActionDock({
  hasSpaceport,
  routeSummary,
  onOpenSpaceport,
  onContinueRoute,
  onOpenStarChart,
}: StarSystemActionDockProps) {
  const hasRoute = (routeSummary?.legs.length ?? 0) > 0 && !!onContinueRoute;
  return (
    <div className="flex w-full flex-col gap-2">
      {hasRoute && routeSummary && onContinueRoute ? (
        <ContinueRouteButton summary={routeSummary} onContinueRoute={onContinueRoute} />
      ) : null}
      {onOpenStarChart ? <StarChartButton primary={!hasRoute} onClick={onOpenStarChart} /> : null}
      {hasSpaceport && onOpenSpaceport ? <BackToSpaceportButton onClick={onOpenSpaceport} /> : null}
    </div>
  );
}

type HubView = 'orbit' | 'list';

const VIEW_OPTIONS = [
  { value: 'orbit', label: 'Orbit' },
  { value: 'list', label: 'List' },
];

function BodyList({
  bodies,
  onSelectBody,
}: {
  bodies: readonly CelestialBody[];
  onSelectBody?: (b: CelestialBody) => void;
}) {
  return (
    <div className="grid w-full gap-1.5">
      {bodies.map((body) => (
        <BodyCard key={body.id} body={body} onSelect={onSelectBody} />
      ))}
    </div>
  );
}

/**
 * StarSystemScreen — orbital hub at a star system (STAR_SYSTEM_HUB).
 * Shows system name + safety badge and the celestial bodies either as a zoomable
 * Orbit View (default) or the vertical List View, switched by a top-right toggle.
 * CTA buttons (Continue Route, Open Star Chart, Back to Spaceport) are rendered via the
 * Screen's actionDock prop.
 */
export function StarSystemScreen({
  systemName = 'Sol',
  systemId = 'sol',
  originalSeed = 'sol-prime-001',
  systemSafety = 'Safe',
  bodies = SOL_BODIES,
  onSelectBody,
  deliveries = [],
  nameOf = (id) => id,
  onCompleteContract,
  probeLaunch,
}: StarSystemScreenProps) {
  const [view, setView] = useState<HubView>('orbit');
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SafetyBadge safety={systemSafety} />
          <h2 className="text-lg font-bold text-foreground">{systemName}</h2>
        </div>
        <PillGroup
          value={view}
          onChange={(v) => v && setView(v as HubView)}
          options={VIEW_OPTIONS}
          className="flex-nowrap gap-1"
        />
      </div>
      {view === 'orbit' ? (
        <StarSystemOrbitView
          key={systemId}
          originalSeed={originalSeed}
          systemId={systemId}
          systemName={systemName}
          bodies={bodies}
          onSelectBody={onSelectBody}
        />
      ) : (
        <BodyList bodies={bodies} onSelectBody={onSelectBody} />
      )}
      {onCompleteContract ? (
        <ReadyDeliveryList items={deliveries} nameOf={nameOf} onComplete={onCompleteContract} />
      ) : null}
      <ProbeSection launch={probeLaunch} />
    </div>
  );
}

import { ArrowLeft, ArrowRight, Map, Navigation, ScanSearch, Store } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack, DockFullWidth } from '@/components/elements/ActionDockGrid';
import { BodyInfoCard } from '@/components/screens/BodyInfoCard';
import type { RouteSummary } from '@/engine/mapTypes';
import type { CelestialBody } from '@/lib/game';
import { ProbeLaunchPanel } from '@/components/probes/ProbeLaunchPanel';
import type { ProbeLaunchView } from '@/lib/probeView';
import { formatEnergyNeeded } from '@/lib/hudFormat';

export interface StarSystemActionDockProps {
  /** Whether the current system hosts a Spaceport. */
  hasSpaceport: boolean;
  /** Active route summary for the "Continue Route" CTA. */
  routeSummary?: RouteSummary;
  /** Body picked in the hub; shows its info card and makes Go to … the primary CTA. */
  selectedBody?: CelestialBody;
  /** Name of the selected body's parent planet (moons only). */
  selectedBodyParentName?: string;
  /** Fired when the player taps Scan <body> (Go to <body> once scanned). */
  onGoToBody?: (body: CelestialBody) => void;
  /** Fired when the player taps Back to Spaceport. */
  onOpenSpaceport?: () => void;
  /** Fired when the player taps Continue Route. */
  onContinueRoute?: () => void;
  /** Fired when the player taps Open Star Chart (opens the drawer's Nav tab). */
  onOpenStarChart?: () => void;
  /** Launch Probe control, docked so it never scrolls; hidden when omitted. */
  probeLaunch?: ProbeLaunchView;
}

const DOCK_BUTTON_CLASS = 'min-h-[48px] w-full min-w-[44px]';

function ContinueRouteButton({
  summary,
  primary,
  onContinueRoute,
}: {
  summary: RouteSummary;
  primary: boolean;
  onContinueRoute: () => void;
}) {
  const firstLeg = summary.legs.at(0);
  if (!firstLeg) return null;
  return (
    <ActionButton
      variant={primary ? 'default' : 'secondary'}
      className={DOCK_BUTTON_CLASS}
      disabled={!summary.canAfford}
      onClick={onContinueRoute}
    >
      <ArrowRight className="mr-2 h-4 w-4" />
      {summary.canAfford
        ? `Continue Route → ${firstLeg.toNodeName} (${firstLeg.energyCost} EN)`
        : `Insufficient Energy (Need ${formatEnergyNeeded(summary.energyShortfall)} EN)`}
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

/** Scan <body> while the body is unscanned; once scanned there is nothing to scan, so Go to. */
function GoToBodyButton({ body, onGo }: { body: CelestialBody; onGo: (b: CelestialBody) => void }) {
  const Icon = body.scanned ? Navigation : ScanSearch;
  return (
    <ActionButton variant="default" className={DOCK_BUTTON_CLASS} onClick={() => onGo(body)}>
      <Icon className="mr-2 h-4 w-4" /> {body.scanned ? 'Go to' : 'Scan'} {body.name}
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

/** The selected body's info card, spanning the dock. */
function SelectedBodyCard({ body, parentName }: { body: CelestialBody; parentName?: string }) {
  return (
    <DockFullWidth>
      <BodyInfoCard body={body} parentName={parentName} />
    </DockFullWidth>
  );
}

interface DockButtons {
  /** Secondary buttons, rendered before Back. */
  secondary: React.ReactNode[];
  /** The single primary CTA, rendered last (bottom-right). */
  primary: React.ReactNode;
}

function routeButton(props: StarSystemActionDockProps, primary: boolean) {
  const { routeSummary, onContinueRoute } = props;
  if (!routeSummary || !onContinueRoute || routeSummary.legs.length === 0) return null;
  return (
    <ContinueRouteButton
      key="route"
      summary={routeSummary}
      primary={primary}
      onContinueRoute={onContinueRoute}
    />
  );
}

/** Picks the one primary CTA (Go > Continue Route > Star Chart) and leaves the rest secondary. */
function pickDockButtons(props: StarSystemActionDockProps): DockButtons {
  const { selectedBody, onGoToBody, onOpenStarChart } = props;
  const go =
    selectedBody && onGoToBody ? (
      <GoToBodyButton key="go" body={selectedBody} onGo={onGoToBody} />
    ) : null;
  const route = routeButton(props, !go);
  const chart = onOpenStarChart ? (
    <StarChartButton key="chart" primary={!route && !go} onClick={onOpenStarChart} />
  ) : null;
  const primary = go ?? route ?? chart;
  return { secondary: [route, chart].filter((b) => b && b !== primary), primary };
}

/**
 * StarSystemActionDock — state-change action bar for the star system hub, so the
 * player is never stuck here. Exactly one primary CTA, always last (bottom-right), in
 * this order of priority:
 *  - Scan <body> (when a planet or moon is selected; its info card sits above)
 *  - Continue Route (when a route is plotted), else Open Star Chart (plan one)
 * The rest are secondary; Back to Spaceport (bottom-left) only appears at systems that have one.
 */
export function StarSystemActionDock(props: StarSystemActionDockProps) {
  const { hasSpaceport, selectedBody, selectedBodyParentName, onOpenSpaceport } = props;
  const { secondary, primary } = pickDockButtons(props);
  return (
    <ActionDockGrid>
      {props.probeLaunch ? (
        <DockFullWidth>
          <ProbeLaunchPanel {...props.probeLaunch} />
        </DockFullWidth>
      ) : null}
      {selectedBody ? (
        <SelectedBodyCard body={selectedBody} parentName={selectedBodyParentName} />
      ) : null}
      {secondary}
      {hasSpaceport && onOpenSpaceport ? (
        <DockBack>
          <BackToSpaceportButton onClick={onOpenSpaceport} />
        </DockBack>
      ) : null}
      {primary}
    </ActionDockGrid>
  );
}

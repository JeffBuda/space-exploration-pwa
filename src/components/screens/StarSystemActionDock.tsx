import { ArrowLeft, ArrowRight, Map, Navigation, ScanSearch, Store } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { BodyInfoCard } from '@/components/screens/BodyInfoCard';
import type { RouteSummary } from '@/engine/mapTypes';
import type { CelestialBody } from '@/lib/game';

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
  const firstLeg = summary.legs[0];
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

/** The selected body's info card with its primary Go to … button underneath. */
function SelectedBodyPanel({
  body,
  parentName,
  onGoToBody,
}: {
  body: CelestialBody;
  parentName?: string;
  onGoToBody?: (body: CelestialBody) => void;
}) {
  return (
    <>
      <BodyInfoCard body={body} parentName={parentName} />
      {onGoToBody ? <GoToBodyButton body={body} onGo={onGoToBody} /> : null}
    </>
  );
}

function RouteAndChartButtons({
  routeSummary,
  onContinueRoute,
  onOpenStarChart,
  goIsPrimary,
}: Pick<StarSystemActionDockProps, 'routeSummary' | 'onContinueRoute' | 'onOpenStarChart'> & {
  goIsPrimary: boolean;
}) {
  const hasRoute = (routeSummary?.legs.length ?? 0) > 0 && !!onContinueRoute;
  return (
    <>
      {hasRoute && routeSummary && onContinueRoute ? (
        <ContinueRouteButton
          summary={routeSummary}
          primary={!goIsPrimary}
          onContinueRoute={onContinueRoute}
        />
      ) : null}
      {onOpenStarChart ? (
        <StarChartButton primary={!hasRoute && !goIsPrimary} onClick={onOpenStarChart} />
      ) : null}
    </>
  );
}

/**
 * StarSystemActionDock — state-change action bar for the star system hub, so the
 * player is never stuck here. Exactly one primary CTA, in this order of priority:
 *  - Scan <body> (when a planet or moon is selected; its info card sits above)
 *  - Continue Route (when a route is plotted), else Open Star Chart (plan one)
 * The rest are secondary; Back to Spaceport only appears at systems that have one.
 */
export function StarSystemActionDock({
  hasSpaceport,
  routeSummary,
  selectedBody,
  selectedBodyParentName,
  onGoToBody,
  onOpenSpaceport,
  onContinueRoute,
  onOpenStarChart,
}: StarSystemActionDockProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      {selectedBody ? (
        <SelectedBodyPanel
          body={selectedBody}
          parentName={selectedBodyParentName}
          onGoToBody={onGoToBody}
        />
      ) : null}
      <RouteAndChartButtons
        routeSummary={routeSummary}
        onContinueRoute={onContinueRoute}
        onOpenStarChart={onOpenStarChart}
        goIsPrimary={!!selectedBody && !!onGoToBody}
      />
      {hasSpaceport && onOpenSpaceport ? <BackToSpaceportButton onClick={onOpenSpaceport} /> : null}
    </div>
  );
}

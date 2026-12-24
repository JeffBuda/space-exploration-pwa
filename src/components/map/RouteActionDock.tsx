import { GAME_CONSTANTS } from '@/engine/constants';
import type { RouteSummary } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatEnergyNeeded } from '@/lib/hudFormat';

export interface RouteActionDockProps {
  summary: RouteSummary;
  /** True when the chart holds a course, even one whose legs do not resolve. */
  hasCourse: boolean;
  /** From the state machine: Begin Transit exists only where warp is allowed. */
  warpAvailable: boolean;
  currentEnergy: number;
  maxEnergy: number;
  /** True when the current system still needs scanning to reveal its outgoing routes. */
  needsScan: boolean;
  onScanSystem?: () => void;
  /** Set course stores the chart as the saved course (SAVE_ROUTE_SLOT). */
  onSaveCourse: () => void;
  onClearRoute: () => void;
  /** Begin Transit executes the chart's course (ENGAGE_WARP). */
  onEngageWarp: () => void;
  /** Another CTA in the same dock is primary (a picked body's Scan / Go to), so Begin Transit steps back. */
  engageSecondary?: boolean;
}

// Desktop: quiet outlines so Begin Transit stays the primary CTA. min-w-0 +
// whitespace-normal let the row shrink/wrap its labels instead of overflowing
// the viewport when a wide fallback font makes the nowrap min-content too wide.
const QUIET_SECONDARY =
  'min-w-0 flex-1 whitespace-normal px-2 xl:flex-none xl:border xl:border-border xl:bg-transparent xl:px-3 xl:text-muted-foreground';
const SAVE_CLASS = `${QUIET_SECONDARY} xl:hover:text-foreground`;
const CLEAR_CLASS = `${QUIET_SECONDARY} border-danger-border/60 text-danger hover:border-danger-border hover:bg-danger-bg hover:text-danger xl:border-danger-border/40 xl:hover:border-danger-border xl:hover:bg-danger-bg xl:hover:text-danger`;

function ScanSystemButton({
  currentEnergy,
  onScan,
}: {
  currentEnergy: number;
  onScan?: () => void;
}) {
  const cost = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;
  return (
    <ActionButton
      variant="default"
      className="w-full xl:w-auto xl:px-3"
      disabled={!onScan || currentEnergy < cost}
      onClick={onScan}
    >
      {`Scan System (${formatWholeNumber(cost)} EN)`}
    </ActionButton>
  );
}

function DockHint({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-center text-label text-[hsl(var(--color-danger))] xl:mr-auto xl:text-left">
      {children}
    </div>
  );
}

interface CourseActionRowProps extends Pick<
  RouteActionDockProps,
  'summary' | 'hasCourse' | 'warpAvailable' | 'onSaveCourse' | 'onClearRoute' | 'onEngageWarp'
> {
  isPrimaryEngage: boolean;
}

function CourseActionRow({
  summary,
  hasCourse,
  warpAvailable,
  isPrimaryEngage,
  onSaveCourse,
  onClearRoute,
  onEngageWarp,
}: CourseActionRowProps) {
  const canFly = summary.legs.length > 0 && summary.canAfford;
  return (
    <div className="flex gap-2 xl:gap-1.5">
      <ActionButton
        variant="secondary"
        disabled={!hasCourse}
        onClick={onSaveCourse}
        className={SAVE_CLASS}
      >
        Set course
      </ActionButton>
      <ActionButton
        variant="outline"
        disabled={!hasCourse}
        onClick={onClearRoute}
        className={CLEAR_CLASS}
      >
        Clear
      </ActionButton>
      {warpAvailable ? (
        <ActionButton
          variant={isPrimaryEngage ? 'default' : 'secondary'}
          disabled={!canFly}
          onClick={onEngageWarp}
          className="min-w-0 flex-2 px-2 whitespace-normal xl:flex-none xl:px-3"
        >
          Begin Transit
        </ActionButton>
      ) : null}
    </div>
  );
}

/**
 * RouteActionDock — the Star Map's route call-to-action stack, docked under the map (thumb
 * reach). Which buttons exist comes from the state
 * machine (warpAvailable for Begin Transit; Set course and Clear are always
 * offered); whether they are enabled comes from the course itself. Exactly one
 * primary CTA: Scan System at the edge of the known map, otherwise Begin Transit.
 */
export function RouteActionDock({
  summary,
  hasCourse,
  warpAvailable,
  currentEnergy,
  maxEnergy,
  needsScan,
  onScanSystem,
  onSaveCourse,
  onClearRoute,
  onEngageWarp,
  engageSecondary = false,
}: RouteActionDockProps) {
  const hasLegs = summary.legs.length > 0;
  const scanCost = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;
  const showCourseRow = !needsScan || hasCourse;
  return (
    <div
      data-testid="route-action-dock"
      className="flex shrink-0 flex-col gap-1 xl:flex-row xl:flex-wrap xl:items-center xl:justify-end xl:gap-1.5 [&_button]:min-h-[48px]"
    >
      {hasLegs && !summary.canAfford ? (
        <DockHint>
          {`Insufficient Energy (Need ${formatEnergyNeeded(summary.energyShortfall)} EN · Max ${formatWholeNumber(maxEnergy)})`}
        </DockHint>
      ) : null}
      {needsScan && currentEnergy < scanCost ? (
        <DockHint>{`Not enough energy to scan (need ${formatWholeNumber(scanCost)} EN)`}</DockHint>
      ) : null}
      {needsScan ? <ScanSystemButton currentEnergy={currentEnergy} onScan={onScanSystem} /> : null}
      {showCourseRow ? (
        <CourseActionRow
          summary={summary}
          hasCourse={hasCourse}
          warpAvailable={warpAvailable}
          isPrimaryEngage={!needsScan && !engageSecondary}
          onSaveCourse={onSaveCourse}
          onClearRoute={onClearRoute}
          onEngageWarp={onEngageWarp}
        />
      ) : null}
    </div>
  );
}

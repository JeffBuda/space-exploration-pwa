import { GAME_CONSTANTS } from '@/engine/constants';
import type { RouteSummary } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { formatEnergyNeeded } from '@/lib/hudFormat';

export interface RouteActionDockProps {
  summary: RouteSummary;
  /** True when the chart holds a course, even one whose legs do not resolve. */
  hasCourse: boolean;
  /** From the state machine: Set course and Clear exist only while the chart is editable. */
  chartEditable: boolean;
  /** From the state machine: Get underway exists only where warp is allowed. */
  warpAvailable: boolean;
  currentEnergy: number;
  maxEnergy: number;
  /** True when the current system still needs scanning to reveal its outgoing routes. */
  needsScan: boolean;
  onScanSystem?: () => void;
  /** Set course stores the chart as the saved course (SAVE_ROUTE_SLOT). */
  onSaveCourse: () => void;
  onClearRoute: () => void;
  /** Get underway executes the chart's course (ENGAGE_WARP). */
  onEngageWarp: () => void;
}

// Desktop: quiet outlines so Get underway stays the primary CTA.
const QUIET_SECONDARY =
  'flex-1 xl:flex-none xl:border xl:border-border xl:bg-transparent xl:px-3 xl:text-muted-foreground';
const SAVE_CLASS = `${QUIET_SECONDARY} xl:hover:text-foreground`;
const CLEAR_CLASS = `${QUIET_SECONDARY} xl:hover:border-destructive/60 xl:hover:bg-destructive/10 xl:hover:text-destructive`;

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
      {`Scan System (${cost} EN)`}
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
  | 'summary'
  | 'hasCourse'
  | 'chartEditable'
  | 'warpAvailable'
  | 'onSaveCourse'
  | 'onClearRoute'
  | 'onEngageWarp'
> {
  isPrimaryEngage: boolean;
}

function CourseActionRow({
  summary,
  hasCourse,
  chartEditable,
  warpAvailable,
  isPrimaryEngage,
  onSaveCourse,
  onClearRoute,
  onEngageWarp,
}: CourseActionRowProps) {
  const canFly = summary.legs.length > 0 && summary.canAfford;
  return (
    <div className="flex gap-2 xl:gap-1.5">
      {chartEditable ? (
        <ActionButton
          variant="secondary"
          disabled={!hasCourse}
          onClick={onSaveCourse}
          className={SAVE_CLASS}
        >
          Set course
        </ActionButton>
      ) : null}
      {chartEditable ? (
        <ActionButton
          variant="secondary"
          disabled={!hasCourse}
          onClick={onClearRoute}
          className={CLEAR_CLASS}
        >
          Clear
        </ActionButton>
      ) : null}
      {warpAvailable ? (
        <ActionButton
          variant={isPrimaryEngage ? 'default' : 'secondary'}
          disabled={!canFly}
          onClick={onEngageWarp}
          className="flex-2 xl:flex-none xl:px-3"
        >
          Get underway
        </ActionButton>
      ) : null}
    </div>
  );
}

/**
 * RouteActionDock — the Map tab's call-to-action stack, pinned to the bottom of
 * the drawer panel (thumb reach). Which buttons exist comes from the state
 * machine (chartEditable, warpAvailable); whether they are enabled comes from the
 * course itself. Exactly one primary CTA: Scan System at the edge of the known
 * map, otherwise Get underway.
 */
export function RouteActionDock({
  summary,
  hasCourse,
  chartEditable,
  warpAvailable,
  currentEnergy,
  maxEnergy,
  needsScan,
  onScanSystem,
  onSaveCourse,
  onClearRoute,
  onEngageWarp,
}: RouteActionDockProps) {
  const hasLegs = summary.legs.length > 0;
  const scanCost = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;
  const showCourseRow = (chartEditable || warpAvailable) && (!needsScan || hasCourse);
  return (
    <div
      data-testid="route-action-dock"
      className="flex shrink-0 flex-col gap-1 border-t border-border bg-card p-2 pt-1.5 xl:flex-row xl:flex-wrap xl:items-center xl:justify-end xl:gap-1.5 xl:px-2 xl:py-1.5 [&_button]:min-h-[48px]"
    >
      {hasLegs && !summary.canAfford ? (
        <DockHint>
          {`Insufficient Energy (Need ${formatEnergyNeeded(summary.energyShortfall)} EN · Max ${maxEnergy})`}
        </DockHint>
      ) : null}
      {needsScan && currentEnergy < scanCost ? (
        <DockHint>{`Not enough energy to scan (need ${scanCost} EN)`}</DockHint>
      ) : null}
      {needsScan ? <ScanSystemButton currentEnergy={currentEnergy} onScan={onScanSystem} /> : null}
      {showCourseRow ? (
        <CourseActionRow
          summary={summary}
          hasCourse={hasCourse}
          chartEditable={chartEditable}
          warpAvailable={warpAvailable}
          isPrimaryEngage={!needsScan}
          onSaveCourse={onSaveCourse}
          onClearRoute={onClearRoute}
          onEngageWarp={onEngageWarp}
        />
      ) : null}
    </div>
  );
}

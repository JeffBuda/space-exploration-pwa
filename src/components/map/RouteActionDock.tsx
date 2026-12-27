import { Eraser } from 'lucide-react';
import { GAME_CONSTANTS } from '@/engine/constants';
import type { RouteSummary } from '@/engine/mapTypes';
import { ActionButton } from '@/components/elements/ActionButton';
import { formatWholeNumber } from '@/lib/formatNumber';
import { formatEnergyNeeded } from '@/lib/hudFormat';

export interface RouteActionDockProps {
  summary: RouteSummary;
  /** True when the chart holds a course, even one whose legs do not resolve. The course bar exists only then. */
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
  /** Deep zoom: the course bar is Begin Transit plus a Clear icon, with no Set course. */
  compact?: boolean;
}

// Desktop: quiet outlines so Begin Transit stays the primary CTA. min-w-0 +
// whitespace-normal let the row shrink/wrap its labels instead of overflowing
// the viewport when a wide fallback font makes the nowrap min-content too wide.
const QUIET_SECONDARY =
  'min-w-0 flex-1 whitespace-normal px-2 xl:flex-none xl:border xl:border-border xl:bg-transparent xl:px-3 xl:text-muted-foreground';
const SAVE_CLASS = `${QUIET_SECONDARY} xl:hover:text-foreground`;
const CLEAR_TONE =
  'border-danger-border/60 text-danger hover:border-danger-border hover:bg-danger-bg hover:text-danger xl:border-danger-border/40 xl:hover:border-danger-border xl:hover:bg-danger-bg xl:hover:text-danger';
const CLEAR_CLASS = `${QUIET_SECONDARY} ${CLEAR_TONE}`;
const CLEAR_ICON_CLASS = `min-w-12 shrink-0 ${CLEAR_TONE}`;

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

/** Why a CTA below is disabled: a course the ship cannot afford, or a scan it cannot pay for. */
function DockHints({
  summary,
  needsScan,
  currentEnergy,
  maxEnergy,
}: Pick<RouteActionDockProps, 'summary' | 'needsScan' | 'currentEnergy' | 'maxEnergy'>) {
  const scanCost = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;
  return (
    <>
      {summary.legs.length > 0 && !summary.canAfford ? (
        <DockHint>
          {`Insufficient Energy (Need ${formatEnergyNeeded(summary.energyShortfall)} EN · Max ${formatWholeNumber(maxEnergy)})`}
        </DockHint>
      ) : null}
      {needsScan && currentEnergy < scanCost ? (
        <DockHint>{`Not enough energy to scan (need ${formatWholeNumber(scanCost)} EN)`}</DockHint>
      ) : null}
    </>
  );
}

interface CourseActionRowProps extends Pick<
  RouteActionDockProps,
  'summary' | 'warpAvailable' | 'onSaveCourse' | 'onClearRoute' | 'onEngageWarp'
> {
  isPrimaryEngage: boolean;
  compact: boolean;
}

/** Clear as an icon, for the compact bar; it keeps the name "Clear" so the control reads the same at every zoom. */
function ClearIconButton({ onClear }: { onClear: () => void }) {
  return (
    <ActionButton
      variant="outline"
      iconOnly
      aria-label="Clear"
      title="Clear course"
      className={CLEAR_ICON_CLASS}
      onClick={onClear}
    >
      <Eraser aria-hidden className="size-5" />
    </ActionButton>
  );
}

function BeginTransitButton(props: { primary: boolean; disabled: boolean; onEngage: () => void }) {
  return (
    <ActionButton
      variant={props.primary ? 'default' : 'secondary'}
      disabled={props.disabled}
      onClick={props.onEngage}
      className="min-w-0 flex-2 px-2 whitespace-normal xl:flex-none xl:px-3"
    >
      Begin Transit
    </ActionButton>
  );
}

/** The course bar's row: Set course, Clear and Begin Transit, or Clear (icon) and Begin Transit when compact. */
function CourseActionRow(props: CourseActionRowProps) {
  const { summary, warpAvailable, isPrimaryEngage, compact, onClearRoute } = props;
  return (
    <div className="flex gap-2 xl:gap-1.5">
      {compact ? null : (
        <ActionButton variant="secondary" onClick={props.onSaveCourse} className={SAVE_CLASS}>
          Set course
        </ActionButton>
      )}
      {compact ? (
        <ClearIconButton onClear={onClearRoute} />
      ) : (
        <ActionButton variant="outline" onClick={onClearRoute} className={CLEAR_CLASS}>
          Clear
        </ActionButton>
      )}
      {warpAvailable ? (
        <BeginTransitButton
          primary={isPrimaryEngage}
          disabled={summary.legs.length === 0 || !summary.canAfford}
          onEngage={props.onEngageWarp}
        />
      ) : null}
    </div>
  );
}

/**
 * RouteActionDock — the Star Map's route call-to-action stack, docked under the map (thumb
 * reach). The course bar (Set course, Clear, Begin Transit) exists only while the chart holds a
 * course, so an empty chart takes no height; Begin Transit is offered only where the state machine
 * allows warp (warpAvailable). Exactly one primary CTA: Scan System at the edge of the known map,
 * otherwise Begin Transit.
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
  compact = false,
}: RouteActionDockProps) {
  if (!needsScan && !hasCourse) return null;
  return (
    <div
      data-testid="route-action-dock"
      className="flex shrink-0 flex-col gap-1 xl:flex-row xl:flex-wrap xl:items-center xl:justify-end xl:gap-1.5 [&_button]:min-h-[48px]"
    >
      <DockHints
        summary={summary}
        needsScan={needsScan}
        currentEnergy={currentEnergy}
        maxEnergy={maxEnergy}
      />
      {needsScan ? <ScanSystemButton currentEnergy={currentEnergy} onScan={onScanSystem} /> : null}
      {hasCourse ? (
        <CourseActionRow
          summary={summary}
          warpAvailable={warpAvailable}
          isPrimaryEngage={!needsScan && !engageSecondary}
          compact={compact}
          onSaveCourse={onSaveCourse}
          onClearRoute={onClearRoute}
          onEngageWarp={onEngageWarp}
        />
      ) : null}
    </div>
  );
}

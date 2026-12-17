import { RouteActionDock } from '@/components/drawer/RouteActionDock';
import {
  buildSummary,
  resolveStarNode,
  resolveNavConfig,
  type NavSection,
  type NavTabConfigProps,
} from './navTabModel';
import { NavScrollArea } from './NavScrollArea';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import type { StarMapDetail } from '@/lib/mapDetail';
import type { RouteSheetView } from '@/lib/routeSheetView';
import type { AutobotPillView } from '@/lib/autobotView';
import { RoutePeek } from '@/components/map/RoutePeek';
import type { ProbeLaunchView, ProbeMarkerView } from '@/lib/probeView';
import type { ActiveTransitVisual, RouteSummary } from '@/engine/mapTypes';

interface NavTabProps extends NavTabConfigProps {
  /** Which parts of the tab to show; the pinned route strips always show. @default 'all' */
  section?: NavSection;
  /** Lanes the player knows are pirated; drawn red-dashed on the map. */
  piratedEdgeIds?: readonly string[];
  /** Per-star map tags (★ Codex target, PORT, unscanned). */
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  /** Zoom-tier detail: backdrop, expanded systems, contract lanes. */
  mapDetail?: StarMapDetail;
  /** The planned route's peek sheet content, or null when nothing is planned. */
  routeSheet?: RouteSheetView | null;
  summary?: RouteSummary;
  routeError?: string | null;
  onEditModeNodeTap?: (nodeId: string) => void;
  onSaveCourse?: () => void;
  onClearRoute?: () => void;
  onRemoveStopAtIndex?: (idx: number) => void;
  onEngageWarp?: () => void;
  /** Defaults to true; false hides Begin Transit. */
  warpAvailable?: boolean;
  /** False when the current system has not been scanned yet (shows the Scan System CTA). */
  isCurrentSystemScanned?: boolean;
  onScanSystem?: () => void;
  /** Launch Probe control (hidden when omitted) and the in-flight probe markers. */
  probeLaunch?: ProbeLaunchView;
  probeMarkers?: readonly ProbeMarkerView[];
  /** Ship mid-lane (IN_TRANSIT / PIRATE_ENCOUNTER), or null/omitted when parked. */
  activeTransit?: ActiveTransitVisual | null;
  /** AutoBot status pill overlay on the map, or null while no charter runs. */
  autobot?: AutobotPillView | null;
  onAutobotAction?: (control: AutobotPillView['action']['control']) => void;
}

function RouteErrorBanner({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="mx-4 mt-2 rounded-lg border border-[hsl(var(--color-danger-border))] bg-[hsl(var(--color-danger-bg))] px-3 py-2 text-xs text-[hsl(var(--color-danger))] xl:mx-2 xl:mt-1 xl:shrink-0 xl:py-1"
    >
      {children}
    </div>
  );
}

/**
 * NavTab — a scrollable area (star map, then the anchored hop list) between two
 * pinned strips: the route summary (RoutePeek) and any route error above, and the
 * RouteActionDock below, so the decision-critical summary and every CTA stay fully
 * visible at any viewport height instead of being cut off at the scroll edge.
 * All route mutations flow through callbacks wired to the reducer by the shell.
 */
export function NavTab(props: NavTabProps) {
  const { summary: summaryProp, onSaveCourse, onClearRoute, onEngageWarp, onScanSystem } = props;
  const config = resolveNavConfig(props);
  const summary = summaryProp ?? buildSummary(config.activeRoute, config.currentEnergy);
  const anchorNode = resolveStarNode(config.nodes, config.routeAnchorId);
  const anchorIsDestination = config.routeAnchorId !== config.currentLocationId;
  const needsScan = Boolean(onScanSystem) && props.isCurrentSystemScanned === false;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <NavScrollArea
        section={props.section ?? 'all'}
        config={config}
        summary={summary}
        anchorNode={anchorNode}
        anchorIsDestination={anchorIsDestination}
        isCurrentSystemScanned={props.isCurrentSystemScanned}
        onRemoveStopAtIndex={props.onRemoveStopAtIndex}
        probeLaunch={props.probeLaunch}
        piratedEdgeIds={props.piratedEdgeIds}
        nodeTags={props.nodeTags}
        mapDetail={props.mapDetail}
        onEditModeNodeTap={props.onEditModeNodeTap}
        probeMarkers={props.probeMarkers}
        activeTransit={props.activeTransit}
        autobot={props.autobot}
        onAutobotAction={props.onAutobotAction}
      />
      {props.routeError ? (
        <div className="shrink-0">
          <RouteErrorBanner>{props.routeError}</RouteErrorBanner>
        </div>
      ) : null}
      {props.routeSheet ? (
        <div className="shrink-0">
          <RoutePeek
            view={props.routeSheet}
            onEngageWarp={() => onEngageWarp?.()}
            onClearRoute={() => onClearRoute?.()}
          />
        </div>
      ) : null}
      <RouteActionDock
        summary={summary}
        currentEnergy={config.currentEnergy}
        maxEnergy={config.maxEnergy}
        hasCourse={config.activeRoute.length > 0}
        warpAvailable={props.warpAvailable !== false}
        needsScan={needsScan}
        onScanSystem={onScanSystem}
        onSaveCourse={() => onSaveCourse?.()}
        onClearRoute={() => onClearRoute?.()}
        onEngageWarp={() => onEngageWarp?.()}
      />
    </div>
  );
}

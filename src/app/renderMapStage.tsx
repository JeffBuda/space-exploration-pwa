import type { ReactNode } from 'react';
import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { canDepart, canEngageWarp } from '@/engine/actionRules';
import { MapStage } from '@/components/map/MapStage';
import { MapDock } from '@/components/map/MapDock';
import type { TransitReadoutView } from '@/components/map/TransitReadout';
import { RouteActionDock } from '@/components/map/RouteActionDock';
import { describeShipStatus } from '@/lib/shipStatus';
import type { MapDockSlot } from '@/components/map/StarMapCanvas';
import { buildHubDockActions } from '@/app/hubDock';
import { buildSelectionSheet, type SelectionSheetInput } from '@/app/selectionSheet';
import { autopylotFollowsShip, autopylotHudView } from '@/lib/autopylotHud';
import type { HubView } from '@/app/shellTypes';
import { buildMapStageData } from '@/app/mapStageView';
import { buildFocusPath } from '@/app/contractFocusView';
import { routeAnchorId } from '@/engine/routeEngine';
import { DOCK_SLOT_MARKER } from '@/lib/sheetDock';
import { selectedBodyIdIn } from '@/lib/mapSelection';
import type { SelectionDescriber } from '@/lib/selectionSheetView';

export interface MapStageOptions {
  /** A blocking sheet holds the ship (mining, ambush loss, colony build): the map is inert. */
  locked?: boolean;
  /** A dismissible sheet is open over the map: it is out of reach until the sheet folds away. */
  covered?: boolean;
  /** At a hub the map frames the ship's own system, lets its bodies be picked and docks the hub's actions. */
  hub?: boolean;
  /** The warp countdown drawn under the moving ship. */
  transitReadout?: TransitReadoutView;
  /** The sheet drawn over the map. */
  sheet?: ReactNode;
  /** Scan System is offered from the selection sheet (not while underway). */
  canScan?: boolean;
}

/**
 * The live Star Map as the main screen of a phase. Every phase that is not a pre-game gate, the
 * end screen or an arcade stage is this map plus a contextual sheet; the map keeps its zoom and
 * mode across phases that render it from the same position.
 */
export function renderMapStage(
  state: GameState,
  view: HubView,
  nodes: Record<string, StarNode>,
  edges: RouteEdge[],
  options: MapStageOptions = {}
): ReactNode {
  const { locked, covered, hub = false, transitReadout } = options;
  const { sheet, canScan = true } = options;
  const data = buildMapStageData(state, nodes, edges, view.summary);
  const focusId = view.contracts.focus.destinationId;
  const focusPath = focusId ? buildFocusPath(edges, routeAnchorId(state), focusId) : null;
  const input: SelectionSheetInput = {
    state,
    view,
    nodes,
    badges: data.nodeBadges ?? {},
    hub,
    canScan,
    card: view.desktop,
  };
  const describeSelection: SelectionDescriber = (selection, options) =>
    buildSelectionSheet(input, selection, options);
  const { selection } = view.mapSelection;
  const selectionHasAction =
    selection !== null && describeSelection(selection, { preview: false })?.action !== undefined;
  return (
    <MapStage
      {...data}
      focusPath={focusPath}
      probeMarkers={view.probes.markers}
      autopylotFollowing={autopylotFollowsShip(autopylotHudView(state.pybot))}
      routeError={view.routeError}
      locked={locked}
      covered={covered}
      transitReadout={transitReadout}
      onEditModeNodeTap={view.onEditModeNodeTap}
      selection={view.mapSelection}
      describeSelection={describeSelection}
      frameSystemId={hub ? state.currentLocationId : null}
      selectedBodyId={hub ? selectedBodyIdIn(selection, state.currentLocationId) : null}
      dock={hub ? hubDockSlot(state, view, selectionHasAction) : undefined}
      onEngageWarp={view.onContinueRoute}
      onClearRoute={view.onClearRoute}
      onRemoveStopAtIndex={view.onRemoveStopAtIndex}
      shipStatus={describeShipStatus(state)}
      courseDock={hub ? undefined : courseDock(state, view)}
    >
      {sheet}
    </MapStage>
  );
}

/**
 * The desktop course bar for a phase that has no map dock of its own: it appears once a course is
 * charted, and the course can be saved and cleared in every phase. Begin Transit leaves the ground
 * or orbit first. The phase's own call to action stays the one primary, so Begin Transit is
 * secondary here.
 */
function courseDock(state: GameState, view: HubView): ReactNode {
  if (state.activeRoute.length === 0) return null;
  return (
    <RouteActionDock
      summary={view.summary}
      hasCourse
      warpAvailable={canDepart(state)}
      currentEnergy={state.currentEnergy}
      maxEnergy={state.maxEnergy}
      needsScan={false}
      onSaveCourse={view.onSaveCourse}
      onClearRoute={view.onClearRoute}
      onEngageWarp={view.onContinueRoute}
      engageSecondary
    />
  );
}

/** The hub's dock: mounts in the shell's dock slot and reads the map's zoom tier to pick its actions. */
function hubDockSlot(state: GameState, view: HubView, selectionHasAction: boolean): MapDockSlot {
  const route = {
    summary: view.summary,
    hasCourse: state.activeRoute.length > 0,
    warpAvailable: canEngageWarp(state.gamePhase),
    currentEnergy: state.currentEnergy,
    maxEnergy: state.maxEnergy,
    needsScan: !view.isCurrentSystemScanned,
    onScanSystem: view.onScanSystem,
    onSaveCourse: view.onSaveCourse,
    onClearRoute: view.onClearRoute,
    onEngageWarp: view.onContinueRoute,
  };
  const hub = buildHubDockActions(view);
  return {
    target: view.dockSlot.element,
    render: (tier) => (
      <MapDock
        route={route}
        tier={tier}
        hub={hub}
        selectionHasAction={selectionHasAction}
        suggestion={view.nextAction}
      />
    ),
  };
}

/** The shell's dock for a hub: an empty mount that the map fills with its tier-aware actions. */
export function renderMapDock(view: HubView): ReactNode {
  return (
    <div
      ref={view.dockSlot.attach}
      className="contents"
      data-testid="map-dock-slot"
      {...DOCK_SLOT_MARKER}
    />
  );
}

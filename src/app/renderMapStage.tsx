import type { ReactNode } from 'react';
import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { canEngageWarp } from '@/engine/actionRules';
import { MapStage } from '@/components/map/MapStage';
import { MapDock } from '@/components/map/MapDock';
import type { MapDockSlot } from '@/components/map/StarMapCanvas';
import { buildHubDockActions } from '@/app/hubDock';
import { isPyBotEnabled } from '@/lib/featureFlags';
import { pybotPillView } from '@/lib/pybotView';
import type { HubView } from '@/app/shellTypes';
import { buildMapStageData } from '@/app/mapStageView';
import { buildFocusPath } from '@/app/contractFocusView';
import { routeAnchorId } from '@/engine/routeEngine';

export interface MapStageOptions {
  /** A blocking sheet holds the ship (mining, ambush loss, colony build): the map is inert. */
  locked?: boolean;
  /** A dismissible sheet is open over the map: it is out of reach until the sheet folds away. */
  covered?: boolean;
  /** At a hub the map frames the ship's own system, lets its bodies be picked and docks the hub's actions. */
  hub?: boolean;
  /** Floats over the bottom of the map (the in-transit countdown). */
  canvasOverlay?: ReactNode;
  /** Desktop stand-in for `canvasOverlay`, in the map toolbar beside the mode switch. */
  toolbarInfo?: ReactNode;
  /** The sheet drawn over the map. */
  sheet?: ReactNode;
  /** Scan System is offered from the telemetry peek (not while underway). */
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
  const { locked, covered, hub = false, canvasOverlay, toolbarInfo } = options;
  const { sheet, canScan = true } = options;
  const data = buildMapStageData(state, nodes, edges, view.summary);
  const focusId = view.contracts.focus.destinationId;
  const focusPath = focusId ? buildFocusPath(edges, routeAnchorId(state), focusId) : null;
  return (
    <MapStage
      {...data}
      focusPath={focusPath}
      probeMarkers={view.probes.markers}
      pybot={isPyBotEnabled(false) ? pybotPillView(state) : null}
      onPyBotAction={(control) =>
        view.dispatch(control === 'pause' ? { type: 'PYBOT_PAUSE' } : { type: 'PYBOT_RESUME' })
      }
      routeError={view.routeError}
      locked={locked}
      covered={covered}
      canvasOverlay={canvasOverlay}
      toolbarInfo={toolbarInfo}
      onEditModeNodeTap={view.onEditModeNodeTap}
      frameSystemId={hub ? state.currentLocationId : null}
      selectedBodyId={hub ? view.hubBodyId : null}
      onSelectBody={hub ? view.onHubBodySelect : undefined}
      dock={hub ? hubDockSlot(state, view) : undefined}
      onEngageWarp={view.onContinueRoute}
      onClearRoute={view.onClearRoute}
      onRemoveStopAtIndex={view.onRemoveStopAtIndex}
      nodePeek={{
        onScanSystem: canScan ? view.onScanSystem : undefined,
        isCurrentSystemScanned: view.isCurrentSystemScanned,
        currentEnergy: state.currentEnergy,
      }}
    >
      {sheet}
    </MapStage>
  );
}

/** The hub's dock: mounts in the shell's dock slot and reads the map's zoom tier to pick its actions. */
function hubDockSlot(state: GameState, view: HubView): MapDockSlot {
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
  const hub = buildHubDockActions(state, view);
  return {
    target: view.dockSlot.element,
    render: (tier) => <MapDock route={route} tier={tier} hub={hub} />,
  };
}

/** The shell's dock for a hub: an empty mount that the map fills with its tier-aware actions. */
export function renderMapDock(view: HubView): ReactNode {
  return <div ref={view.dockSlot.attach} className="contents" data-testid="map-dock-slot" />;
}

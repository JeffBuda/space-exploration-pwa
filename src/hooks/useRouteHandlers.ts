import { lookup } from '@/lib/records';
import { useCallback } from 'react';
import type { GameState, GameAction } from '@/engine/gameStateMachine';
import { planEditModeTap } from '@/lib/knownMap';
import { departureActions } from '@/engine/actionRules';
import { buildAnchoredChain, removeRouteStopAtIndex, routeAnchorId } from '@/engine/routeEngine';
import type { RouteSummary, StarNode } from '@/engine/mapTypes';

interface UseRouteHandlersParams {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  mapNodes: Record<string, StarNode>;
  _mapEdges: unknown[];
  setRouteError: (error: string | null) => void;
  summary: RouteSummary;
  /** Desktop: a tap on a distant known star charts the whole lane path to it. */
  autoRoute?: boolean;
}

function resolveMapNode(currentLocationId: string, nodes: Record<string, StarNode>): StarNode {
  return (
    nodes[currentLocationId] ?? {
      id: currentLocationId,
      name: currentLocationId,
      x: 0,
      y: 0,
      isDiscovered: true,
      hasSpaceport: false,
      isFrontier: false,
      safety: 'Safe',
      bodyCount: 0,
      resourceHints: [],
    }
  );
}

export function useRouteHandlers({
  state,
  dispatch,
  mapNodes,
  _mapEdges,
  setRouteError,
  summary,
  autoRoute = false,
}: UseRouteHandlersParams) {
  const handleEditModeNodeTap = useCallback(
    (nodeId: string) => {
      const plan = planEditModeTap(state, nodeId, { autoRoute });
      setRouteError(plan.error);
      plan.actions.forEach((action) => dispatch(action));
    },
    [state, dispatch, setRouteError, autoRoute]
  );

  const handleRemoveStopAtIndex = useCallback(
    (legIndex: number) => {
      const chain = buildAnchoredChain(routeAnchorId(state), state.activeRoute);
      const kept = removeRouteStopAtIndex(chain, legIndex);
      const next = kept.slice(1);
      if (next.length === 0) {
        dispatch({ type: 'CLEAR_ROUTE' });
        return;
      }
      const current = state.activeRoute;
      if (
        next.length === current.length &&
        next.every((id: string, i: number) => id === current[i])
      )
        return;
      dispatch({ type: 'CLEAR_ROUTE' });
      for (const id of next) dispatch({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: id } });
    },
    [state, dispatch]
  );

  const handleEngageWarp = useCallback(() => {
    const firstLeg = summary.legs.at(0);
    const departure = departureActions(state);
    if (!firstLeg || !summary.canAfford || departure === null) return;
    departure.forEach((action) => dispatch(action));
    dispatch({
      type: 'ENGAGE_WARP',
      payload: {
        firstLegEnergyCost: firstLeg.energyCost,
        firstLegSeconds: firstLeg.durationSeconds,
      },
    });
  }, [dispatch, summary, state]);

  const handleScanSystem = useCallback(() => dispatch({ type: 'SCAN_CURRENT_SYSTEM' }), [dispatch]);

  const handleClearRoute = useCallback(() => {
    setRouteError(null);
    dispatch({ type: 'CLEAR_ROUTE' });
  }, [dispatch, setRouteError]);

  const handleSaveCourse = useCallback(() => {
    dispatch({ type: 'SAVE_ROUTE_SLOT' });
  }, [dispatch]);

  const destinationHasSpaceport = !!(
    state.activeHop && lookup(mapNodes, state.activeHop.toNodeId)?.hasSpaceport
  );
  const node = resolveMapNode(state.currentLocationId, mapNodes);

  return {
    handleEditModeNodeTap,
    handleRemoveStopAtIndex,
    handleEngageWarp,
    handleScanSystem,
    handleClearRoute,
    handleSaveCourse,
    destinationHasSpaceport,
    node,
  };
}

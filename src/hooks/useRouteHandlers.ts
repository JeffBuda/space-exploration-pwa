import { lookup } from '@/lib/records';
import { useCallback } from 'react';
import type { GameState, GameAction } from '@/engine/gameStateMachine';
import { planEditModeTap } from '@/lib/knownMap';
import { buildAnchoredChain, removeRouteStopAtIndex, routeAnchorId } from '@/engine/routeEngine';
import type { RouteSummary, StarNode } from '@/engine/mapTypes';
import { SAVED_COURSE_SLOT_ID } from '@/lib/routeSlots';

interface UseRouteHandlersParams {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  mapNodes: Record<string, StarNode>;
  _mapEdges: unknown[];
  setRouteError: (error: string | null) => void;
  summary: RouteSummary;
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
}: UseRouteHandlersParams) {
  const handleEditModeNodeTap = useCallback(
    (nodeId: string) => {
      const plan = planEditModeTap(state, nodeId);
      setRouteError(plan.error);
      plan.actions.forEach((action) => dispatch(action));
    },
    [state, dispatch, setRouteError]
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
    if (!firstLeg || !summary.canAfford) return;
    dispatch({
      type: 'ENGAGE_WARP',
      payload: {
        firstLegEnergyCost: firstLeg.energyCost,
        firstLegSeconds: firstLeg.durationSeconds,
      },
    });
  }, [dispatch, summary]);

  const handleScanSystem = useCallback(() => dispatch({ type: 'SCAN_CURRENT_SYSTEM' }), [dispatch]);

  const handleClearRoute = useCallback(() => {
    setRouteError(null);
    dispatch({ type: 'CLEAR_ROUTE' });
  }, [dispatch, setRouteError]);

  const handleSaveCourse = useCallback(() => {
    dispatch({ type: 'SAVE_ROUTE_SLOT', payload: { slotId: SAVED_COURSE_SLOT_ID } });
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

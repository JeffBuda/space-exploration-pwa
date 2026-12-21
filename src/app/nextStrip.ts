import { lookup } from '@/lib/records';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { ObjectiveStripProps } from '@/components/elements/ObjectiveStrip';
import type { DrawerTabId } from '@/lib/featureFlags';
import { knownMapOf } from '@/playkit/autopilot/advisor';
import { pathTo } from '@/playkit/autopilot/graph';
import { nextObjective, visibleObjective, type Objective } from '@/playkit/autopilot/objective';
import {
  describeObjective,
  describeObjectiveElaboration,
  type ObjectiveNames,
} from '@/app/objectiveCopy';

/** Where a tap on the Next strip leads. None of these engages warp. */
export type StripTap =
  | { readonly kind: 'OPEN_PANEL'; readonly panel: DrawerTabId }
  | { readonly kind: 'SHOW_MAP' }
  | { readonly kind: 'SELECT_BODY'; readonly bodyId: string }
  | { readonly kind: 'PLOT_ROUTE'; readonly actions: readonly GameAction[] };

/** The shell's side of a tap: open a panel, show the map, preselect a hub body, or plot a route. */
export interface StripHandlers {
  readonly dispatch: ((action: GameAction) => void) | undefined;
  readonly openPanel: (panel: DrawerTabId) => void;
  readonly showMap: () => void;
  readonly selectHubBody: (bodyId: string) => void;
}

export function namesOf(state: GameState): ObjectiveNames {
  return {
    node: (nodeId) => lookup(state.universeNodes, nodeId)?.name ?? nodeId,
    body: (bodyId) =>
      (lookup(state.universeBodies, state.currentLocationId) ?? []).find((b) => b.id === bodyId)
        ?.name ?? bodyId,
  };
}

function routeActions(state: GameState, nodeId: string): GameAction[] {
  const stops = pathTo(knownMapOf(state).table, state.currentLocationId, nodeId);
  const alreadyPlotted =
    stops.length === state.activeRoute.length && stops.every((s, i) => s === state.activeRoute[i]);
  if (alreadyPlotted) return [];
  const clear: GameAction[] = state.activeRoute.length > 0 ? [{ type: 'CLEAR_ROUTE' }] : [];
  return [
    ...clear,
    ...stops.map((id): GameAction => ({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: id } })),
  ];
}

function travelTap(state: GameState, nodeId: string): StripTap {
  return { kind: 'PLOT_ROUTE', actions: routeActions(state, nodeId) };
}

/** What tapping the strip does for this objective, or null when the step is done from the dock. */
export function resolveStripTap(state: GameState, objective: Objective): StripTap | null {
  switch (objective.kind) {
    case 'COMPLETE_CONTRACT':
      return { kind: 'OPEN_PANEL', panel: 'achievements' };
    case 'SELL_CARGO':
    case 'TAKE_LOAN':
      return null;
    case 'SCAN_BODY':
      return state.gamePhase === 'STAR_SYSTEM_HUB' && state.selectedBodyId !== objective.bodyId
        ? { kind: 'SELECT_BODY', bodyId: objective.bodyId }
        : null;
    case 'TRAVEL_TO':
      return travelTap(state, objective.nodeId);
    case 'SCAN_SYSTEM':
      return { kind: 'SHOW_MAP' };
    case 'ARRIVING':
    case 'ACKNOWLEDGE_PIRATE_LOSS':
    case 'EVADE_PIRATES':
    case 'END_GAME':
    case 'EXPLORE_FREELY':
    case 'MINE':
    case 'WAIT_FOR_ENERGY':
      return null;
  }
}

/** A handler that plots the route to a destination and opens the map, exactly as the Next strip does. */
export function destinationHandler(
  state: GameState,
  handlers: StripHandlers
): (nodeId: string) => void {
  return (nodeId) => {
    pressFor(travelTap(state, nodeId), handlers)();
  };
}

function pressFor(tap: StripTap, handlers: StripHandlers): () => void {
  switch (tap.kind) {
    case 'OPEN_PANEL':
      return () => {
        handlers.openPanel(tap.panel);
      };
    case 'SHOW_MAP':
      return () => {
        handlers.showMap();
      };
    case 'SELECT_BODY':
      return () => {
        handlers.selectHubBody(tap.bodyId);
      };
    case 'PLOT_ROUTE':
      return () => {
        tap.actions.forEach((action) => handlers.dispatch?.(action));
        handlers.showMap();
      };
  }
}

/** The Next strip's props for the current state; undefined on the install gate. */
export function resolveNextStrip(
  state: GameState,
  handlers: StripHandlers
): ObjectiveStripProps | undefined {
  if (state.gamePhase === 'INSTALL_GATE') return undefined;
  if (state.minigames.pendingResult) {
    return {
      title: 'Claim the result',
      detail: 'The minigame finished. Claim it to continue.',
      explanation:
        'The minigame finished and its result is waiting to be claimed. Claim it to apply what you found to your run.',
      missionConnection:
        'Claiming the result applies whatever you mined or found so it counts toward your mission totals and end-game funds.',
      primaryLabel: 'Claim result',
      onPress: undefined,
    };
  }
  const objective = visibleObjective(state, nextObjective(state));
  const { title, detail } = describeObjective(objective, namesOf(state));
  const { explanation, missionConnection, primaryLabel } = describeObjectiveElaboration(
    objective,
    namesOf(state)
  );
  const tap = resolveStripTap(state, objective);
  return {
    title,
    detail,
    explanation,
    missionConnection,
    primaryLabel,
    onPress: tap ? pressFor(tap, handlers) : undefined,
  };
}

/**
 * The Next strip as the Welcome Back sheet's button. A trip stays on the HUD strip only: the
 * sheet offers the other next steps, not a route to plot from it. The end-game step is also
 * excluded — its "Screenshot your run" title must never become a sheet button; Resume alone
 * dismisses onto the end-game screen.
 */
export function resolveAwayNextStrip(
  state: GameState,
  handlers: StripHandlers
): ObjectiveStripProps | undefined {
  const kind = nextObjective(state).kind;
  if (kind === 'TRAVEL_TO' || kind === 'END_GAME') return undefined;
  return resolveNextStrip(state, handlers);
}

import type { GameState } from '@/engine/gameStateMachine';
import type { HubDockActionsProps } from '@/components/map/HubDockActions';
import type { CelestialBody } from '@/lib/game';
import type { HubView } from '@/app/shellTypes';

/** Scan <body> is the player's yes and starts the scan at once; a scanned body is only orbited. */
function goToBody(state: GameState, view: HubView, body: CelestialBody): void {
  view.dispatch(
    state.scannedBodyIds.includes(body.id)
      ? { type: 'SELECT_BODY', payload: { bodyId: body.id } }
      : { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: body.id } }
  );
}

/** What the hub's dock offers at the ship's own system, resolved from the picked body and the run. */
export function buildHubDockActions(state: GameState, view: HubView): HubDockActionsProps {
  const selectedBody = view.bodies.find((body) => body.id === view.hubBodyId);
  const parent = view.bodies.find((body) => body.id === selectedBody?.parentBodyId);
  return {
    selectedBody,
    selectedBodyParentName: parent?.name,
    onGoToBody: (body) => goToBody(state, view, body),
    onClearSelection: () => view.onHubBodySelect(null),
    onOpenSpaceport: view.node.hasSpaceport
      ? () => view.dispatch({ type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } })
      : undefined,
    probeLaunch: view.probes.launch,
    deliveries: view.contracts.deliveries,
    nameOf: view.contracts.nameOf,
    onCompleteContract: view.contracts.onComplete,
  };
}

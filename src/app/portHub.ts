import type { GameState } from '@/engine/gameStateMachine.types';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { ELEMENTS } from '@/lib/elements';
import type { PortHubBadges } from '@/components/screens/HubTile';

/** Counts shown on the Spaceport hub tiles: Codex elements still for sale, and unaccepted jobs. */
export function resolvePortHubBadges(state: GameState): PortHubBadges {
  const discovered = new Set(state.discoveredElementIds);
  return {
    codexCount: ELEMENTS.filter((el) => !discovered.has(el.atomicNumber)).length,
    newContractCount: getAvailableContractsForPort(state, state.currentLocationId).length,
    activeLoanCount: state.activeLoans.length,
  };
}

/**
 * The contract board at the ship's current port, read through the engine's
 * fog-of-war selector only — so a listing whose destination is uncharted can
 * never be shown, matched or accepted by the Ship Co-Pilot. Kept in its own
 * leaf module so the planner, the target selector and the intent/reference
 * resolvers can all read the board without importing each other.
 */
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import type { ContractListing, GameState } from '@/engine/gameStateMachine.types';

/** The board at the ship's current port, fog-filtered by the engine. */
export function availableContracts(state: GameState): readonly ContractListing[] {
  return getAvailableContractsForPort(state, state.currentLocationId);
}

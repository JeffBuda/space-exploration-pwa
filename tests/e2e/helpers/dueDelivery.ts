/**
 * A run with passenger contracts already due where the ship is (Sol), so a spec can reach the
 * delivery cue and the Complete Delivery buttons without flying an accept-and-travel journey.
 */
import { getAvailableContractsForPort, type GameState } from '../../../src/lib/universe';
import { baseSeed, hubSeed } from './phaseScenarios';

type ActiveContracts = GameState['activeContracts'];

/** Passenger orders have no cargo to carry, so a due one is always deliverable. */
function dueAtSol(count: number): ActiveContracts {
  const listings = getAvailableContractsForPort(baseSeed({ gamePhase: 'SPACEPORT_WELCOME' }), 'sol')
    .filter((job) => job.kind === 'passenger')
    .slice(0, count);
  if (listings.length < count) throw new Error(`generated Sol board has no ${count} passengers`);
  return listings.map((listing) => ({
    ...listing,
    originSystemId: listing.destinationSystemId,
    destinationSystemId: 'sol',
    acceptedAtElapsedSeconds: 0,
    remainingSeconds: null,
  }));
}

/** The hub at Sol with `count` deliveries ready to hand in; `phase` defaults to the hub. */
export function dueDeliveryRun(
  count = 1,
  phase: GameState['gamePhase'] = 'STAR_SYSTEM_HUB'
): { state: GameState; contracts: ActiveContracts; payoutCredits: number } {
  const contracts = dueAtSol(count);
  const payoutCredits = contracts.reduce((sum, c) => sum + c.bidCredits + c.depositCredits, 0);
  return {
    state: { ...hubSeed, gamePhase: phase, activeRoute: [], activeContracts: contracts },
    contracts,
    payoutCredits,
  };
}

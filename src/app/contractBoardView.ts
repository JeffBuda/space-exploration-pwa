import type { GameState, ContractListing } from '@/engine/gameStateMachine.types';
import { loadSavedCourse } from '@/engine/savedCourse';
import {
  activeDecision,
  assessFeasibility,
  crPerEnergy,
  listingStatus,
} from '@/lib/contractDecision';
import type { ContractCardView } from '@/lib/contractSort';
import { tripTable, type TripTable } from '@/lib/contractTrip';
import { buildDeliveryItems, type DeliveryItem } from '@/lib/contractView';
import { marketAt } from '@/engine/portMarkets';
import { lookup } from '@/lib/records';

function unitsHeld(state: GameState, symbol: string | undefined): number {
  return symbol ? (lookup(state.cargo, symbol) ?? 0) : 0;
}

/** Destinations whose trips the board needs: every listing and every accepted contract. */
export function boardDestinations(
  listings: readonly ContractListing[],
  state: Pick<GameState, 'activeContracts'>
): readonly string[] {
  const ids = [...listings, ...state.activeContracts].map((c) => c.destinationSystemId);
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}

/**
 * Stops a contract can be "on the way" to: the plotted route, the saved course
 * (only when it still loads from here over known lanes), and the leg in flight.
 */
function contractRouteStops(state: GameState): ReadonlySet<string> {
  const savedStops = loadSavedCourse({ ...state, activeRoute: [] }).activeRoute;
  const stops = new Set([...state.activeRoute, ...savedStops]);
  if (state.activeHop) stops.add(state.activeHop.toNodeId);
  return stops;
}

/** Offered contracts as decision cards: CR/EN, feasibility, hold status. */
export function buildContractCards(
  state: GameState,
  listings: readonly ContractListing[],
  trips: TripTable
): readonly ContractCardView[] {
  const prices = marketAt(state.portMarkets, state.currentLocationId).prices;
  const stops = contractRouteStops(state);
  return listings.map((listing) => {
    const trip = lookup(trips, listing.destinationSystemId) ?? null;
    const symbol = listing.elementSymbol;
    return {
      listing,
      trip,
      crPerEnergy: crPerEnergy(listing.bidCredits, trip),
      feasibility: assessFeasibility(trip, listing.timeLimitSeconds),
      status: listingStatus(
        listing,
        unitsHeld(state, symbol),
        symbol !== undefined && symbol in prices
      ),
      onTheWay: stops.has(listing.destinationSystemId),
    };
  });
}

/** Accepted contracts for the Job Board tray, each carrying its decision data. */
export function buildActiveTray(state: GameState, trips: TripTable): readonly DeliveryItem[] {
  return buildDeliveryItems(state).map((item) => ({
    ...item,
    decision: activeDecision(
      item.contract,
      unitsHeld(state, item.contract.elementSymbol),
      item.atDestination && item.blockReason === undefined,
      lookup(trips, item.contract.destinationSystemId) ?? null
    ),
  }));
}

/** The whole Job Board model for a state, trips included (one-shot form for stories and tests). */
export function buildJobBoard(state: GameState, listings: readonly ContractListing[]) {
  const trips = tripTable(state, boardDestinations(listings, state));
  return {
    cards: buildContractCards(state, listings, trips),
    tray: buildActiveTray(state, trips),
  };
}

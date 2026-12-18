/**
 * Contract (Job Board) handlers and the shared contract clock.
 *
 * `advanceContractsBySeconds` is the single place contract timers move: the TICK /
 * TIME_SKIP_CLICK handlers and `resolveOfflineProgression` all call it, so a
 * contract expires identically online and offline. Pure and copy-on-write.
 */
import { isRecord, omitKey } from '@/lib/records';
import type {
  ActiveContract,
  ExpiredContractNotice,
  GameAction,
  GameState,
} from './gameStateMachine.types';
import { MAX_ACTIVE_CONTRACTS, MAX_RECENT_EXPIRED_CONTRACTS } from './constants';
import { countDown } from './clock';
import { contractTitle, getAvailableContractsForPort } from './contractEngine';
import {
  applyCreditDelta,
  checkBankruptcy,
  evaluateFinancialAlerts,
  normalizeBankruptcyLimit,
} from './financials';

// ── Phase transitions ────────────────────────────────────────────────────────

export function handleEnterJobBoard(state: GameState): GameState {
  if (state.gamePhase !== 'SPACEPORT_WELCOME') return state;
  return { ...state, gamePhase: 'SPACEPORT_JOB_BOARD' };
}

export function handleLeaveJobBoard(state: GameState): GameState {
  if (state.gamePhase !== 'SPACEPORT_JOB_BOARD') return state;
  return { ...state, gamePhase: 'SPACEPORT_WELCOME' };
}

// ── Accept ───────────────────────────────────────────────────────────────────

export function handleAcceptContract(state: GameState, action: GameAction): GameState {
  const { contract } = (action as Extract<GameAction, { type: 'ACCEPT_CONTRACT' }>).payload;
  if (state.gamePhase !== 'SPACEPORT_JOB_BOARD' || !isRecord(contract)) return state;
  if (state.activeContracts.length >= MAX_ACTIVE_CONTRACTS) return state;
  if (contract.originSystemId !== state.currentLocationId) return state;
  // Re-derive the listing from the fog-of-war filter: it rejects any contract that
  // targets an undiscovered or unroutable system, and never trusts payload amounts.
  const listing = getAvailableContractsForPort(state, state.currentLocationId).find(
    (candidate) => candidate.id === contract.id
  );
  if (!listing) return state;
  if (state.credits < listing.depositCredits) return state;

  const accepted: ActiveContract = {
    ...listing,
    acceptedAtElapsedSeconds: state.elapsedSeconds,
    remainingSeconds: listing.timeLimitSeconds,
  };
  const paid = applyCreditDelta(state, {
    kind: 'CONTRACT_DEPOSIT',
    deltaCredits: -listing.depositCredits,
    description: `Contract deposit (${contractTitle(listing)})`,
    systemId: listing.originSystemId,
  });
  return evaluateFinancialAlerts({
    ...paid,
    activeContracts: [...state.activeContracts, accepted],
  });
}

// ── Complete ─────────────────────────────────────────────────────────────────

// Docked phases, plus the system hub: most Spaceport-less destinations (every Sol
// neighbor, in practice) can only be delivered to from orbit.
const DELIVERY_PHASES: ReadonlySet<GameState['gamePhase']> = new Set([
  'SPACEPORT_WELCOME',
  'SPACEPORT_JOB_BOARD',
  'STAR_SYSTEM_HUB',
]);

export type DeliveryBlocker = 'wrong_phase' | 'wrong_location' | 'expired' | 'missing_cargo';

/** Why `contract` cannot be turned in right now, or null when it can. */
export function getDeliveryBlocker(
  state: GameState,
  contract: ActiveContract
): DeliveryBlocker | null {
  if (!DELIVERY_PHASES.has(state.gamePhase)) return 'wrong_phase';
  if (contract.destinationSystemId !== state.currentLocationId) return 'wrong_location';
  if (contract.remainingSeconds !== null && contract.remainingSeconds <= 0) return 'expired';
  if (contract.kind !== 'element_supply') return null;
  const held = state.cargo[contract.elementSymbol ?? ''] ?? 0;
  return held >= (contract.elementQuantity ?? 0) ? null : 'missing_cargo';
}

function withoutUnits(
  cargo: GameState['cargo'],
  symbol: string,
  units: number
): GameState['cargo'] {
  const remaining = (cargo[symbol] ?? 0) - units;
  return remaining <= 0 ? omitKey(cargo, symbol) : { ...cargo, [symbol]: remaining };
}

export function handleCompleteContract(state: GameState, action: GameAction): GameState {
  const { contractId } = (action as Extract<GameAction, { type: 'COMPLETE_CONTRACT' }>).payload;
  const contract = state.activeContracts.find((active) => active.id === contractId);
  if (!contract || getDeliveryBlocker(state, contract) !== null) return state;

  const cargo =
    contract.kind === 'element_supply'
      ? withoutUnits(state.cargo, contract.elementSymbol ?? '', contract.elementQuantity ?? 0)
      : state.cargo;
  const payout = contract.bidCredits + contract.depositCredits;
  const paid = applyCreditDelta(state, {
    kind: 'CONTRACT_PAYOUT',
    deltaCredits: payout,
    description: `Contract payout (${contractTitle(contract)})`,
    systemId: contract.destinationSystemId,
  });
  return evaluateFinancialAlerts({
    ...paid,
    cargo,
    contractsCompletedCount: state.contractsCompletedCount + 1,
    activeContracts: state.activeContracts.filter((active) => active.id !== contractId),
  });
}

// ── Expiry notices ───────────────────────────────────────────────────────────

export function handleDismissExpiredContractNotice(
  state: GameState,
  action: GameAction
): GameState {
  const { payload } = action as Extract<GameAction, { type: 'DISMISS_EXPIRED_CONTRACT_NOTICE' }>;
  if (state.recentExpiredContracts.length === 0) return state;
  const contractId = payload?.contractId;
  if (contractId === undefined) return { ...state, recentExpiredContracts: [] };
  return {
    ...state,
    recentExpiredContracts: state.recentExpiredContracts.filter(
      (notice) => notice.id !== contractId
    ),
  };
}

function toExpiredNotice(contract: ActiveContract, expiredAtTick: number): ExpiredContractNotice {
  return {
    id: contract.id,
    kind: contract.kind,
    title: contractTitle(contract),
    originSystemId: contract.originSystemId,
    destinationSystemId: contract.destinationSystemId,
    depositCredits: contract.depositCredits,
    bidCredits: contract.bidCredits,
    expiredAtTick,
  };
}

// ── Shared contract clock ────────────────────────────────────────────────────

/**
 * Advance the game clock and every timed active contract by `deltaSeconds`.
 *
 * A contract reaching `remainingSeconds <= 0` is removed (freeing its slot), its
 * upfront deposit stays forfeited (it was already paid), and an
 * `ExpiredContractNotice` is appended to `recentExpiredContracts`.
 */
export function advanceContractsBySeconds(state: GameState, deltaSeconds: number): GameState {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return state;
  const elapsedSeconds = state.elapsedSeconds + deltaSeconds;
  // Untimed contracts (`remainingSeconds === null`) never age and never expire.
  const aged = state.activeContracts.map((contract) =>
    contract.remainingSeconds === null
      ? contract
      : { ...contract, remainingSeconds: countDown(contract.remainingSeconds, deltaSeconds) }
  );
  const hasExpired = (contract: ActiveContract) =>
    contract.remainingSeconds !== null && contract.remainingSeconds <= 0;
  const expired = aged.filter(hasExpired);
  const totalElapsedSeconds = state.totalElapsedSeconds + deltaSeconds;
  if (expired.length === 0)
    return { ...state, elapsedSeconds, totalElapsedSeconds, activeContracts: aged };

  const notices = expired.map((contract) => toExpiredNotice(contract, Math.floor(elapsedSeconds)));
  return {
    ...state,
    elapsedSeconds,
    totalElapsedSeconds,
    activeContracts: aged.filter((contract) => !hasExpired(contract)),
    recentExpiredContracts: [...state.recentExpiredContracts, ...notices].slice(
      -MAX_RECENT_EXPIRED_CONTRACTS
    ),
  };
}

/** Notices present in `after` but not in `before` (referential: untouched ones are shared). */
export function newlyExpiredNotices(
  before: GameState,
  after: GameState
): readonly ExpiredContractNotice[] {
  return after.recentExpiredContracts.filter(
    (notice) => !before.recentExpiredContracts.includes(notice)
  );
}

// ── Debug handlers ──────────────────────────────────────────────────────────────

/** Debug payloads come from free-text inputs, so coerce rather than trust the declared number type. */
function toWholeNumber(value: unknown): number {
  const whole = Number(value);
  return Number.isFinite(whole) ? Math.floor(whole) : 0;
}

export function handleDebugSetCredits(state: GameState, action: GameAction): GameState {
  const { credits } = (action as Extract<GameAction, { type: 'DEBUG_SET_CREDITS' }>).payload;
  const validated = Math.max(0, toWholeNumber(credits));
  const adjusted = applyCreditDelta(state, {
    kind: 'OTHER',
    deltaCredits: validated - state.credits,
    description: 'Debug credit adjustment',
  });
  return evaluateFinancialAlerts(adjusted);
}

export function handleDebugSetBankruptcyLimit(state: GameState, action: GameAction): GameState {
  const limitCredits =
    action.type === 'DEBUG_SET_BANKRUPTCY_LIMIT' ? action.payload.limitCredits : 0;
  // Raising the limit past the balance is a crossing like any other: the run ends at once.
  return checkBankruptcy(
    evaluateFinancialAlerts({
      ...state,
      bankruptcyCreditLimit: normalizeBankruptcyLimit(limitCredits),
    })
  );
}

export function handleDebugSetEnergy(state: GameState, action: GameAction): GameState {
  const { energy } = (action as Extract<GameAction, { type: 'DEBUG_SET_ENERGY' }>).payload;
  const validated = Math.min(state.maxEnergy, Math.max(0, toWholeNumber(energy)));
  return { ...state, currentEnergy: validated };
}

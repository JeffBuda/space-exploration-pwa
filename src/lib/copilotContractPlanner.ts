/**
 * Spaceport contract plans for the Ship Co-Pilot: the Job Board list (search and
 * sort applied), the player's active contracts, one contract's details, the
 * eligibility checks behind "can I…?" questions, accepting a contract, and
 * turning one in. Read-only plans reply at once; accept/complete become proposals
 * the session confirms before anything is dispatched, and every plan is
 * re-checked against the live state (and previewed through the real reducer)
 * before its actions run.
 *
 * Contracts are read only through the engine's fog-of-war selector
 * (`getAvailableContractsForPort`), so a listing whose destination is uncharted
 * can never be shown, matched or accepted here.
 */
import { MAX_ACTIVE_CONTRACTS } from '@/engine/constants';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import { getDeliveryBlocker } from '@/engine/gameStateMachine.contracts';
import type { ActiveContract, ContractListing, GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';
import {
  contractOrderLabel,
  deliveryBlockerReason,
  formatContractTime,
  formatDeadlineLabel,
  formatSlotUsage,
} from './contractView';
import { applyContractQuery } from './copilotContractQuery';
import {
  SPACEPORT_PHASES,
  actionPlan,
  blockedPlan,
  readOnlyPlan,
  systemNameOf,
} from './copilotPlanSupport';
import type { ContractCommand, CopilotPlan } from './copilotTypes';
import { formatCredits } from './game';

/** The board at the ship's current port, fog-filtered by the engine. */
export function availableContracts(state: GameState): readonly ContractListing[] {
  return getAvailableContractsForPort(state, state.currentLocationId);
}

function kindLabel(contract: ContractListing): string {
  return contract.kind === 'passenger' ? 'Passenger' : 'Element Supply';
}

function timeLabel(contract: ContractListing): string {
  return contract.timeLimitSeconds === null
    ? 'No deadline'
    : formatDeadlineLabel(contract.timeLimitSeconds);
}

function lineFor(contract: ContractListing, index: number, state: GameState): string {
  const dest = systemNameOf(state, contract.destinationSystemId);
  return (
    `#${index + 1} ${contractOrderLabel(contract)} (${kindLabel(contract)}) — ` +
    `${systemNameOf(state, contract.originSystemId)} → ${dest}, ${contract.hopCount} hop${contract.hopCount === 1 ? '' : 's'}, ` +
    `pays +${contract.bidCredits} CR, deposit -${contract.depositCredits} CR, ${timeLabel(contract)}`
  );
}

/** Ship has no board here: no spaceport, or not docked/immediately at one. */
function noBoardText(state: GameState): string {
  const here = lookup(state.universeNodes, state.currentLocationId);
  if (here?.hasSpaceport !== true) {
    return `${systemNameOf(state, state.currentLocationId)} has no spaceport, so there is no contract board here. Fly to a starport to see its contracts.`;
  }
  return `No contracts are available here on your known charts.`;
}

function planAvailable(
  command: Extract<ContractCommand, { kind: 'contracts_available' }>,
  state: GameState
): CopilotPlan {
  const all = availableContracts(state);
  const shown = applyContractQuery(all, command.filter ?? {}, state.credits, command.sort);
  if (shown.length === 0) {
    const text =
      all.length === 0 ? noBoardText(state) : 'No contracts match that on my known charts.';
    return readOnlyPlan('List contracts for sale', { text });
  }
  const header = `Contracts for sale at ${systemNameOf(state, state.currentLocationId)} (${shown.length} of ${all.length}, ${formatSlotUsage(state.activeContracts.length)} slots used):`;
  const text = [header, ...shown.map((contract, i) => lineFor(contract, i, state))].join('\n');
  return readOnlyPlan('List contracts for sale', { text });
}

/** Delivery readiness wording for one active contract. */
export function deliveryStatusOf(state: GameState, contract: ActiveContract): string {
  const blocker = getDeliveryBlocker(state, contract);
  if (blocker === null) return 'Ready to turn in here';
  if (blocker === 'wrong_location') {
    return `Deliver at ${systemNameOf(state, contract.destinationSystemId)}`;
  }
  if (blocker === 'missing_cargo') {
    const held = state.cargo[contract.elementSymbol ?? ''] ?? 0;
    return `Need ${contract.elementQuantity ?? 0} ${contract.elementSymbol ?? ''} in cargo (holding ${held})`;
  }
  return deliveryBlockerReason(blocker);
}

function activeLine(contract: ActiveContract, index: number, state: GameState): string {
  const left =
    contract.remainingSeconds === null
      ? 'No deadline'
      : `${formatContractTime(contract.remainingSeconds)} left`;
  return (
    `#${index + 1} ${contractOrderLabel(contract)} (${kindLabel(contract)}) — ` +
    `${systemNameOf(state, contract.destinationSystemId)}, ${contract.hopCount} hops, ` +
    `pays +${contract.bidCredits} CR, ${left}. ${deliveryStatusOf(state, contract)}.`
  );
}

function planActive(state: GameState): CopilotPlan {
  const active = state.activeContracts;
  if (active.length === 0) {
    return readOnlyPlan('List active contracts', {
      text: `You have no active contracts (${formatSlotUsage(0)} slots used). Say "list contracts" at a spaceport to see what's for sale.`,
    });
  }
  const header = `Your active contracts (${formatSlotUsage(active.length)}):`;
  const text = [header, ...active.map((contract, i) => activeLine(contract, i, state))].join('\n');
  return readOnlyPlan('List active contracts', { text });
}

function findAvailable(state: GameState, contractId: string): ContractListing | undefined {
  return availableContracts(state).find((contract) => contract.id === contractId);
}

function planInfo(
  command: Extract<ContractCommand, { kind: 'contract_info' }>,
  state: GameState
): CopilotPlan {
  if (command.source === 'active') {
    const index = state.activeContracts.findIndex((c) => c.id === command.contractId);
    const contract = index >= 0 ? state.activeContracts[index] : undefined;
    if (!contract) {
      return readOnlyPlan('Inspect contract', { text: 'That contract is no longer active.' });
    }
    return readOnlyPlan('Inspect contract', { text: activeLine(contract, index, state) });
  }
  const board = availableContracts(state);
  const index = board.findIndex((c) => c.id === command.contractId);
  const contract = index >= 0 ? board[index] : undefined;
  if (!contract) {
    return readOnlyPlan('Inspect contract', {
      text: 'That contract is not on the board here on my known charts.',
    });
  }
  return readOnlyPlan('Inspect contract', { text: lineFor(contract, index, state) });
}

function acceptBlocker(state: GameState, contract: ContractListing): string | null {
  if (!SPACEPORT_PHASES.has(state.gamePhase) || state.gamePhase === 'SPACEPORT_MARKET') {
    return 'Contracts are accepted at a spaceport job board. Dock first — say "port".';
  }
  if (state.activeContracts.length >= MAX_ACTIVE_CONTRACTS) {
    return `All ${MAX_ACTIVE_CONTRACTS} contract slots are in use (${formatSlotUsage(state.activeContracts.length)}). Turn one in before taking another.`;
  }
  if (state.credits < contract.depositCredits) {
    return `The deposit is ${contract.depositCredits} CR but you have ${formatCredits(state.credits)} CR (short by ${contract.depositCredits - state.credits} CR).`;
  }
  return null;
}

function planAcceptCheck(contractId: string, state: GameState): CopilotPlan {
  const contract =
    findAvailable(state, contractId) ?? state.activeContracts.find((c) => c.id === contractId);
  if (!contract) {
    return readOnlyPlan('Check contract acceptance', {
      text: 'That contract is not available on my known charts here.',
    });
  }
  if (state.activeContracts.some((active) => active.id === contractId)) {
    return readOnlyPlan('Check contract acceptance', {
      text: `You already hold ${contractOrderLabel(contract)} — it's one of your ${formatSlotUsage(state.activeContracts.length)} active contracts.`,
    });
  }
  const blocker = acceptBlocker(state, contract);
  const text = blocker
    ? `You can't accept ${contractOrderLabel(contract)} right now: ${blocker} You have ${formatCredits(state.credits)} CR and ${formatSlotUsage(state.activeContracts.length)} contract slots used.`
    : `Yes — you can accept ${contractOrderLabel(contract)}: you're at the job board, the -${contract.depositCredits} CR deposit fits your ${formatCredits(state.credits)} CR, and you use ${formatSlotUsage(state.activeContracts.length)} of ${MAX_ACTIVE_CONTRACTS} slots. It pays +${contract.bidCredits} CR on delivery.`;
  return readOnlyPlan('Check contract acceptance', { text });
}

function planAccept(contractId: string, state: GameState): CopilotPlan {
  const contract = findAvailable(state, contractId);
  if (!contract) {
    return blockedPlan(
      'Accept contract',
      "That contract is not on the board here on my known charts, so it can't be accepted."
    );
  }
  const title = contractOrderLabel(contract);
  const summary =
    `Accept ${title} — ${systemNameOf(state, contract.originSystemId)} → ${systemNameOf(state, contract.destinationSystemId)}, ` +
    `${timeLabel(contract)}, pays +${contract.bidCredits} CR, upfront deposit -${contract.depositCredits} CR`;
  const blocker = acceptBlocker(state, contract);
  if (blocker) return blockedPlan(summary, blocker);
  const actions =
    state.gamePhase === 'SPACEPORT_WELCOME'
      ? ([{ type: 'ENTER_JOB_BOARD' }, { type: 'ACCEPT_CONTRACT', payload: { contract } }] as const)
      : ([{ type: 'ACCEPT_CONTRACT', payload: { contract } }] as const);
  return actionPlan(state, summary, [...actions], (next) => ({
    text: `Accepted ${title} to ${systemNameOf(state, contract.destinationSystemId)}. Deposit paid: -${contract.depositCredits} CR (Credits: ${formatCredits(next.credits)} CR). Active contracts: ${formatSlotUsage(next.activeContracts.length)}. Deliver it at the destination spaceport before ${timeLabel(contract) === 'No deadline' ? 'its deadline' : `${timeLabel(contract)} runs out`}.`,
  }));
}

function completeBlockerText(state: GameState, contract: ActiveContract): string | null {
  const blocker = getDeliveryBlocker(state, contract);
  if (blocker === null) return null;
  if (blocker === 'wrong_location') {
    return `Turn it in at ${systemNameOf(state, contract.destinationSystemId)} — you're in ${systemNameOf(state, state.currentLocationId)}.`;
  }
  if (blocker === 'missing_cargo') {
    const held = state.cargo[contract.elementSymbol ?? ''] ?? 0;
    return `You need ${contract.elementQuantity ?? 0} ${contract.elementSymbol ?? ''} in cargo but hold ${held}.`;
  }
  if (blocker === 'expired') return 'That contract has expired, so it can no longer be turned in.';
  return 'Turn contracts in from a star system or spaceport screen at the destination.';
}

function planCompleteCheck(contractId: string, state: GameState): CopilotPlan {
  const contract = state.activeContracts.find((c) => c.id === contractId);
  if (!contract) {
    return readOnlyPlan('Check contract delivery', {
      text: "You don't hold that contract, so there's nothing to turn in.",
    });
  }
  const blocker = completeBlockerText(state, contract);
  const text = blocker
    ? `Not yet: ${contractOrderLabel(contract)} can't be turned in here. ${blocker}`
    : `Yes — ${contractOrderLabel(contract)} is ready to turn in here for +${contract.bidCredits + contract.depositCredits} CR (${contract.bidCredits} payout + ${contract.depositCredits} deposit back). Say "complete delivery" and confirm.`;
  return readOnlyPlan('Check contract delivery', { text });
}

function planComplete(contractId: string, state: GameState): CopilotPlan {
  const contract = state.activeContracts.find((c) => c.id === contractId);
  if (!contract) return blockedPlan('Turn in contract', "You don't hold that contract.");
  const title = contractOrderLabel(contract);
  const cargoPart =
    contract.kind === 'element_supply'
      ? ` — deduct ${contract.elementQuantity ?? 0} ${contract.elementSymbol ?? ''} from cargo`
      : '';
  const summary = `Turn in ${title}${cargoPart} for +${contract.bidCredits + contract.depositCredits} CR`;
  const blocker = completeBlockerText(state, contract);
  if (blocker) return blockedPlan(summary, blocker);
  return actionPlan(
    state,
    summary,
    [{ type: 'COMPLETE_CONTRACT', payload: { contractId } }],
    (next) => ({
      text: `Turned in ${title}. Awarded +${contract.bidCredits + contract.depositCredits} CR (Credits: ${formatCredits(next.credits)} CR). Active contracts: ${formatSlotUsage(next.activeContracts.length)}.`,
    })
  );
}

/** Resolve one contract command against `state`. */
export function planContractCommand(command: ContractCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'contracts_available':
      return planAvailable(command, state);
    case 'contracts_active':
      return planActive(state);
    case 'contract_info':
      return planInfo(command, state);
    case 'contract_accept':
      return planAccept(command.contractId, state);
    case 'contract_complete':
      return planComplete(command.contractId, state);
    case 'contract_accept_check':
      return planAcceptCheck(command.contractId, state);
    case 'contract_complete_check':
      return planCompleteCheck(command.contractId, state);
  }
}

/** Displayed contract ids for a list command, so a follow-up index resolves in order. */
export function displayedContractIds(
  command: ContractCommand,
  state: GameState
): readonly string[] | null {
  if (command.kind === 'contracts_available') {
    return applyContractQuery(
      availableContracts(state),
      command.filter ?? {},
      state.credits,
      command.sort
    ).map((contract) => contract.id);
  }
  if (command.kind === 'contracts_active') {
    return state.activeContracts.map((contract) => contract.id);
  }
  return null;
}

/** Contextual chat suggestions: contracts only where they can be acted on. */
export function contractSuggestions(state: GameState): readonly string[] {
  if (SPACEPORT_PHASES.has(state.gamePhase)) {
    return state.gamePhase === 'SPACEPORT_JOB_BOARD'
      ? ['list contracts', 'show my contracts', 'sort contracts by payout']
      : ['list contracts', 'show my contracts'];
  }
  const ready = state.activeContracts.some(
    (contract) => getDeliveryBlocker(state, contract) === null
  );
  return ready ? ['complete delivery'] : [];
}

/** How contracts work, for the "how do contracts work?" question. */
export function contractsHowToText(state: GameState): string {
  return (
    `Contracts are the spaceport job board: accept one and you pay an upfront deposit, then deliver ` +
    `the passenger or the required elements to the destination spaceport before its deadline (or any time when there is none). ` +
    `You hold at most ${MAX_ACTIVE_CONTRACTS} at once (${formatSlotUsage(state.activeContracts.length)} now). ` +
    `Turning one in refunds the deposit and pays the bid. Say "list contracts" at a spaceport, ` +
    `"accept contract 1" to take one (I'll confirm first), and "complete delivery" at the destination.`
  );
}

/**
 * Contract target resolution for the Ship Co-Pilot: picks one listing out of a
 * candidate pool by contract id, display index, destination system (revealed
 * systems only), passenger name, or element. Pure matching over the engine's
 * fog-filtered pools — nothing here can resolve a contract the pool lacks.
 */
import type { ContractListing, GameState } from '@/engine/gameStateMachine.types';
import { matchTarget, type MatchVia } from './copilotMatch';
import { systemNameOf } from './copilotPlanSupport';
import { contractOrderLabel } from './contractView';
import { formatWholeNumber } from './formatNumber';
import { availableContracts } from './copilotContractBoard';
import { spokenWordValue } from './copilotSpokenNumbers';
import { elementCandidates } from './copilotTargetScope';

export type SelectorResult =
  | { readonly status: 'match'; readonly contract: ContractListing }
  | { readonly status: 'ambiguous'; readonly matches: readonly ContractListing[] }
  | { readonly status: 'none' };

/** Every contiguous span of up to three words, longest first. */
function spans(words: readonly string[]): readonly string[][] {
  const out: string[][] = [];
  for (let length = Math.min(3, words.length); length >= 1; length--) {
    for (let start = 0; start + length <= words.length; start++) {
      out.push(words.slice(start, start + length));
    }
  }
  return out;
}

function subsetResult(matches: readonly ContractListing[]): SelectorResult {
  if (matches.length === 0) return { status: 'none' };
  const only = matches.at(0);
  return matches.length === 1 && only !== undefined
    ? { status: 'match', contract: only }
    : { status: 'ambiguous', matches };
}

/** The candidate named by any contiguous span of `words`, longest first. */
export function spanMatch(
  words: readonly string[],
  candidates: readonly { readonly keys: readonly string[]; readonly value: string }[]
): { readonly value: string; readonly via: MatchVia } | undefined {
  for (const span of spans(words)) {
    const result = matchTarget(span.join(' '), candidates);
    if (result.status === 'match') return { value: result.value, via: result.via };
  }
  return undefined;
}

function bySpan(
  words: readonly string[],
  candidates: readonly { readonly keys: readonly string[]; readonly value: string }[],
  pick: (value: string) => readonly ContractListing[]
): SelectorResult {
  for (const span of spans(words)) {
    const result = matchTarget(span.join(' '), candidates);
    if (result.status === 'match') {
      const subset = pick(result.value);
      if (subset.length > 0) return subsetResult(subset);
    }
  }
  return { status: 'none' };
}

function destinationNames(state: GameState, live: readonly ContractListing[]) {
  const ids = [...new Set(live.map((contract) => contract.destinationSystemId))];
  return ids
    .filter((id) => state.revealedNodeIds.includes(id))
    .map((id) => ({ value: id, keys: [id, systemNameOf(state, id)] }));
}

function passengerCandidates(live: readonly ContractListing[]) {
  return live
    .filter((c) => c.kind === 'passenger' && c.passengerName !== undefined)
    .map((c) => ({
      value: c.id,
      keys: [c.passengerName ?? '', ...(c.passengerName ?? '').split(/\s+/)],
    }));
}

/** Resolve a contract selector (index, destination, passenger, element, id). */
export function resolveContractSelector(
  words: readonly string[],
  live: readonly ContractListing[],
  displayOrder: readonly ContractListing[],
  state: GameState
): SelectorResult {
  const idHit = live.find((contract) => words.includes(contract.id));
  if (idHit) return { status: 'match', contract: idHit };
  const digitToken = words.find((word) => /^\d+$/.test(word));
  const spokenIndex = words
    .map((word) => spokenWordValue(word))
    .find((value) => value !== undefined);
  const namesContract = words.some((w) => w.startsWith('contract') || w === 'delivery');
  const index = namesContract
    ? digitToken !== undefined
      ? Number.parseInt(digitToken, 10)
      : spokenIndex
    : undefined;
  if (index !== undefined) {
    const contract = displayOrder.at(index - 1);
    return contract === undefined ? { status: 'none' } : { status: 'match', contract };
  }
  const dest = bySpan(words, destinationNames(state, live), (destId) =>
    live.filter((c) => c.destinationSystemId === destId)
  );
  if (dest.status !== 'none') return dest;
  const passenger = bySpan(words, passengerCandidates(live), (id) =>
    live.filter((c) => c.id === id)
  );
  if (passenger.status !== 'none') return passenger;
  return bySpan(words, elementCandidates(), (symbol) =>
    live.filter((c) => c.kind === 'element_supply' && c.elementSymbol === symbol)
  );
}

/** Contracts in `live` that a bare name (destination, passenger, element) picks out. */
export function pickContractsByName(
  words: readonly string[],
  live: readonly ContractListing[],
  state: GameState
): readonly ContractListing[] {
  const withoutIndex = words.filter((word) => !/^\d+$/.test(word));
  const result = resolveContractSelector(withoutIndex, live, live, state);
  if (result.status === 'match') return [result.contract];
  return result.status === 'ambiguous' ? result.matches : [];
}

export type ClarificationAction = 'accept' | 'complete' | 'info';

function contractShortLine(contract: ContractListing, index: number, state: GameState): string {
  return `#${formatWholeNumber(index + 1)} ${contractOrderLabel(contract)} → ${systemNameOf(state, contract.destinationSystemId)} (+${formatWholeNumber(contract.bidCredits)} CR, -${formatWholeNumber(contract.depositCredits)} CR)`;
}

export function missingContractText(
  action: ClarificationAction,
  live: readonly ContractListing[],
  state: GameState
): string {
  if (live.length === 0) {
    return action === 'complete'
      ? 'You have no active contracts to turn in.'
      : 'No contracts are available here on my known charts.';
  }
  const lines = live.slice(0, 8).map((contract, i) => contractShortLine(contract, i, state));
  return `Which contract?${lines.length ? `\n${lines.join('\n')}` : ''}\nSay a number (e.g. "1"), a destination, a passenger name, or an element.`;
}

export function ambiguousContractText(
  matches: readonly ContractListing[],
  live: readonly ContractListing[],
  state: GameState
): string {
  const lines = matches.map((contract) =>
    contractShortLine(contract, live.indexOf(contract), state)
  );
  return `That matches several contracts:\n${lines.join('\n')}\nWhich # do you mean?`;
}

export function noMatchingContractText(action: ClarificationAction): string {
  if (action === 'complete') return "You don't hold a contract matching that.";
  if (action === 'info') return "I can't find that contract on my known charts.";
  return "I can't find that contract on the board here on my known charts.";
}

/** Listing text for a stored clarification, naming only fog-visible contracts. */
export function contractClarificationText(
  draft: { readonly action: ClarificationAction; readonly ids: readonly string[] },
  state: GameState
): string {
  const pool = draft.action === 'complete' ? state.activeContracts : availableContracts(state);
  const found = draft.ids.flatMap((id) => pool.find((c) => c.id === id) ?? []);
  if (found.length === 0) return noMatchingContractText(draft.action);
  return ambiguousContractText(found, pool, state);
}

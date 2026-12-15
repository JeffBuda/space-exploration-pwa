/**
 * Search and sort wording for Spaceport contract listings: turns the words of a
 * "find contracts to Kepler-186 paying over 500" clause into a typed filter/sort,
 * and applies it to the engine's fog-filtered board. Pure data in, pure lists out —
 * destinations resolve only against revealed systems, so an uncharted name simply
 * matches nothing and is never echoed back.
 */
import type { ContractListing, GameState } from '@/engine/gameStateMachine.types';
import { spanMatch } from './copilotContractSelector';
import { lookup } from '@/lib/records';
import { elementCandidates, systemCandidates } from './copilotTargetScope';
import type { ContractFilter, ContractSort } from './copilotTypes';

export interface ContractQuery {
  readonly filter: ContractFilter;
  readonly sort?: ContractSort;
}

const KIND_ELEMENT_WORDS: ReadonlySet<string> = new Set([
  'cargo',
  'supply',
  'element',
  'elements',
  'haul',
]);

function joined(words: readonly string[]): string {
  return words.join(' ');
}

/** A revealed system named in these words after a "to", or anywhere as a span. */
function destinationIn(words: readonly string[], state: GameState): string | undefined {
  const candidates = systemCandidates(state);
  const toIndex = words.lastIndexOf('to');
  const pools = [toIndex >= 0 ? words.slice(toIndex + 1) : [], words];
  for (const pool of pools) {
    const hit = spanMatch(pool, candidates);
    if (hit !== undefined) return hit.value;
  }
  return undefined;
}

/** An element named after for/needing/needs, or directly before "contract". */
function elementIn(words: readonly string[]): string | undefined {
  const hinted = words.some(
    (word, i) =>
      ['for', 'needing', 'needs', 'need', 'requiring'].includes(word) && i < words.length - 1
  );
  const beforeContract = words.some(
    (word, i) => word.startsWith('contract') && i > 0 && words[i - 1] !== 'the'
  );
  if (!hinted && !beforeContract) return undefined;
  const hit = spanMatch(words, elementCandidates());
  return hit !== undefined && hit.via !== 'prefix' ? hit.value : undefined;
}

function numberNear(words: readonly string[], wanted: readonly string[]): number | undefined {
  for (let i = 0; i < words.length; i++) {
    if (!/^\d+$/.test(words[i])) continue;
    const near = [...words.slice(Math.max(0, i - 3), i), ...words.slice(i + 1, i + 3)];
    if (wanted.some((word) => near.includes(word))) return Number.parseInt(words[i], 10);
  }
  return undefined;
}

function maxHopsIn(text: string): number | undefined {
  const within =
    /within (\d{1,9}) hops?/.exec(text) ?? /(\d{1,9}) hops? or (?:less|fewer)/.exec(text);
  if (within) return Number.parseInt(within[1], 10);
  const lessThan = /less than (\d{1,9}) hops?/.exec(text);
  if (lessThan) return Number.parseInt(lessThan[1], 10) - 1;
  const atMost =
    /at most (\d{1,9}) hops?/.exec(text) ?? /(\d{1,9}) hops? or (?:under|below)/.exec(text);
  if (atMost) return Number.parseInt(atMost[1], 10);
  return undefined;
}

const TIME_UNIT_SECONDS: Readonly<Record<string, number>> = {
  m: 60,
  min: 60,
  mins: 60,
  minute: 60,
  minutes: 60,
  h: 3600,
  hr: 3600,
  hrs: 3600,
  hour: 3600,
  hours: 3600,
  d: 86400,
  day: 86400,
  days: 86400,
};

function maxTimeIn(text: string): number | undefined {
  const match =
    /(?:under|within|below|at most|less than)\s+(\d+)\s*(minutes?|mins?|hours?|hrs?|days?|[mhd])\b/.exec(
      text
    );
  if (!match) return undefined;
  const unit = lookup(TIME_UNIT_SECONDS, match[2]);
  return unit === undefined ? undefined : Number.parseInt(match[1], 10) * unit;
}

const SORT_KEYS: readonly (readonly [ContractSort['key'], readonly string[]])[] = [
  ['payout', ['payout', 'reward', 'pay']],
  ['deposit', ['deposit', 'risk']],
  ['hops', ['hops', 'hop', 'distance', 'travel']],
  ['deadline', ['deadline']],
];

const DEFAULT_DIRECTION: Readonly<Record<ContractSort['key'], ContractSort['direction']>> = {
  payout: 'desc',
  deposit: 'asc',
  hops: 'asc',
  deadline: 'asc',
};

/** The sort key named after "by" (direction words may sit between), else by time/risk hints. */
function sortKeyOf(text: string, words: readonly string[]): ContractSort['key'] | undefined {
  const byIndex = words.indexOf('by');
  const pool = byIndex >= 0 ? words.slice(byIndex + 1) : [];
  const named = SORT_KEYS.find(([, triggers]) =>
    triggers.some((trigger) => pool.includes(trigger))
  )?.[0];
  if (named !== undefined) return named;
  if (/\btime (?:remaining|limit|left)\b/.test(text)) return 'deadline';
  if (words.includes('risk')) return 'deposit';
  if (!words.some((word) => ['sort', 'order'].includes(word))) return undefined;
  return SORT_KEYS.find(([, triggers]) => triggers.some((trigger) => words.includes(trigger)))?.[0];
}

function sortIn(text: string, words: readonly string[]): ContractSort | undefined {
  const key = sortKeyOf(text, words);
  if (key === undefined) return undefined;
  const descWords = ['descending', 'highest', 'largest', 'biggest', 'most'];
  const ascWords = ['ascending', 'lowest', 'least', 'fewest', 'shortest', 'smallest'];
  const direction = descWords.some((word) => words.includes(word))
    ? 'desc'
    : ascWords.some((word) => words.includes(word))
      ? 'asc'
      : DEFAULT_DIRECTION[key];
  return { key, direction };
}

type MutableFilter = { -readonly [K in keyof ContractFilter]?: ContractFilter[K] };

function kindAndDistanceOf(text: string, words: readonly string[], filter: MutableFilter): void {
  if (/\bpassengers?\b/.test(text)) filter.kind = 'passenger';
  else if (words.some((word) => KIND_ELEMENT_WORDS.has(word))) filter.kind = 'element_supply';
  const hops = maxHopsIn(text);
  if (hops !== undefined) filter.maxHops = hops;
  if (words.includes('local')) filter.distanceTier = 'local';
  else if (words.includes('epic')) filter.distanceTier = 'epic';
  else if (/\bmid[-\s]range\b/.test(text)) filter.distanceTier = 'mid_range';
}

function destinationAndElementOf(
  words: readonly string[],
  state: GameState,
  filter: MutableFilter
): void {
  const destination = destinationIn(words, state);
  // A named destination off the known charts matches nothing (and is never echoed).
  if (destination !== undefined) filter.destinationSystemId = destination;
  else if (words.includes('to')) filter.destinationSystemId = '';
  const element = elementIn(words);
  if (element !== undefined) filter.elementSymbol = element;
  else if (
    words.some((word) => ['needing', 'needs', 'requiring'].includes(word)) ||
    (words.includes('for') && !words.includes('sale'))
  ) {
    filter.elementSymbol = '';
  }
}

function moneyOf(text: string, words: readonly string[], filter: MutableFilter): void {
  const payoutWords = ['paying', 'pays', 'over', 'above', 'least', 'than', 'reward', 'payout', '+'];
  const payout = numberNear(
    words.filter((word) => word !== 'deposit'),
    payoutWords
  );
  if (payout !== undefined && !/\bdeposit\b[^.]*\b(under|below|less)\b/.test(text)) {
    filter.minPayout = payout;
  }
  const deposit = numberNear(words, ['deposit', 'risk']);
  if (deposit !== undefined && words.some((w) => w === 'deposit' || w === 'risk')) {
    filter.maxDeposit = deposit;
  }
}

function timingOf(text: string, words: readonly string[], filter: MutableFilter): void {
  if (words.some((word) => word.startsWith('afford'))) filter.affordableOnly = true;
  if (/no[-\s]deadline|untimed|without (?:a )?deadline|no time limit/.test(text)) {
    filter.noDeadlineOnly = true;
  }
  const maxTime = maxTimeIn(text);
  if (maxTime !== undefined) filter.maxTimeLimitSeconds = maxTime;
}

/** Parse the filter and sort a contract search clause carries. */
export function parseContractQuery(words: readonly string[], state: GameState): ContractQuery {
  const text = joined(words);
  const filter: MutableFilter = {};
  kindAndDistanceOf(text, words, filter);
  destinationAndElementOf(words, state, filter);
  moneyOf(text, words, filter);
  timingOf(text, words, filter);
  const sort = sortIn(text, words);
  return sort === undefined ? { filter } : { filter, sort };
}

function matchesRoute(contract: ContractListing, filter: ContractFilter): boolean {
  if (filter.kind !== undefined && contract.kind !== filter.kind) return false;
  if (
    filter.destinationSystemId !== undefined &&
    contract.destinationSystemId !== filter.destinationSystemId
  )
    return false;
  if (filter.maxHops !== undefined && contract.hopCount > filter.maxHops) return false;
  if (filter.distanceTier !== undefined && contract.distanceTier !== filter.distanceTier)
    return false;
  return !(
    filter.elementSymbol !== undefined &&
    !(contract.kind === 'element_supply' && contract.elementSymbol === filter.elementSymbol)
  );
}

function matchesMoneyAndTime(
  contract: ContractListing,
  filter: ContractFilter,
  credits: number
): boolean {
  if (filter.minPayout !== undefined && contract.bidCredits < filter.minPayout) return false;
  if (filter.maxDeposit !== undefined && contract.depositCredits > filter.maxDeposit) return false;
  if (filter.affordableOnly === true && contract.depositCredits > credits) return false;
  if (filter.noDeadlineOnly === true && contract.timeLimitSeconds !== null) return false;
  return !(
    filter.maxTimeLimitSeconds !== undefined &&
    (contract.timeLimitSeconds === null || contract.timeLimitSeconds > filter.maxTimeLimitSeconds)
  );
}

function matchesFilter(
  contract: ContractListing,
  filter: ContractFilter,
  credits: number
): boolean {
  return matchesRoute(contract, filter) && matchesMoneyAndTime(contract, filter, credits);
}

const SORT_VALUE: Readonly<Record<ContractSort['key'], (contract: ContractListing) => number>> = {
  payout: (contract) => contract.bidCredits,
  deposit: (contract) => contract.depositCredits,
  hops: (contract) => contract.hopCount,
  // Untimed contracts sort as infinitely far away: last ascending, first descending.
  deadline: (contract) => contract.timeLimitSeconds ?? Number.POSITIVE_INFINITY,
};

/** Filter then order a board listing. The input order survives ties (stable sort). */
export function applyContractQuery(
  listings: readonly ContractListing[],
  filter: ContractFilter,
  credits: number,
  sort?: ContractSort
): readonly ContractListing[] {
  const filtered = listings.filter((contract) => matchesFilter(contract, filter, credits));
  if (sort === undefined) return filtered;
  const valueOf = SORT_VALUE[sort.key];
  const sign = sort.direction === 'desc' ? -1 : 1;
  return [...filtered].sort((a, b) => sign * (valueOf(a) - valueOf(b)));
}

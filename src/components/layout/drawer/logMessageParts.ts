/** Small shared helpers for the Log's message builders (kept pure, no React). */
import { formatWholeNumber } from '@/lib/formatNumber';
import { getElementBySymbol } from '@/lib/game';
import { isRecord } from '@/lib/records';
import type { LogCategory, LogNames, RawLogEntry } from './logTypes';

export interface DescribedEntry {
  readonly category: LogCategory;
  readonly message: string;
}

export type StateDiff = NonNullable<RawLogEntry['stateDiff']>;

/** "Iron (Fe)", or the bare symbol for an unknown element. */
export function elementLabel(symbol: string): string {
  const element = getElementBySymbol(symbol);
  return element ? `${element.name} (${symbol})` : symbol;
}

export function made(category: LogCategory, message: string): DescribedEntry {
  return { category, message };
}

export const num = (value: unknown): number => (typeof value === 'number' ? value : 0);
export const str = (value: unknown): string => (typeof value === 'string' ? value : '');

/** First non-empty string among `values`, else '' (empty strings fall through, unlike `??`). */
export const firstNonEmpty = (...values: (string | null | undefined)[]): string =>
  values.find((value) => value !== undefined && value !== '') ?? '';

// ── Diff readers ─────────────────────────────────────────────────────────────

/** Per-element change in the hold (positive = gained); empty when the entry has no cargo detail. */
export function cargoDeltas(diff: StateDiff | undefined): Record<string, number> {
  const side = (value: unknown): Readonly<Record<string, unknown>> => {
    if (!isRecord(value) || !isRecord(value.items)) return {};
    return value.items;
  };
  const before = side(diff?.cargo?.prev);
  const after = side(diff?.cargo?.next);
  const symbols = new Set([...Object.keys(before), ...Object.keys(after)]);
  const deltas: Record<string, number> = {};
  for (const symbol of symbols) {
    const delta = num(after[symbol]) - num(before[symbol]);
    if (delta !== 0) deltas[symbol] = delta;
  }
  return deltas;
}

/** "3 Iron (Fe), 2 Gold (Au)" for the entries of `deltas` whose sign matches `sign`. */
export function describeUnits(deltas: Record<string, number>, sign: 1 | -1): string {
  return Object.entries(deltas)
    .filter(([, delta]) => Math.sign(delta) === sign)
    .map(([symbol, delta]) => `${formatWholeNumber(Math.abs(delta))} ${elementLabel(symbol)}`)
    .join(', ');
}

export function numberChange(entry: RawLogEntry, key: string): number {
  const diff = entry.stateDiff?.[key];
  return diff ? num(diff.next) - num(diff.prev) : 0;
}

export function addedIds(diff: StateDiff[string] | undefined): string[] {
  if (!diff || !Array.isArray(diff.next)) return [];
  const before = new Set<unknown>(Array.isArray(diff.prev) ? diff.prev : []);
  return diff.next.filter((id) => !before.has(id)).map(String);
}

export interface ContractLike {
  id?: string;
  kind?: string;
  passengerName?: string;
  elementSymbol?: string;
  elementQuantity?: number;
  destinationSystemId?: string;
  originSystemId?: string;
  bidCredits?: number;
  title?: string;
}

const optStr = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

const optNum = (value: unknown): number | undefined =>
  typeof value === 'number' ? value : undefined;

/** Narrow an untrusted persisted object into a `ContractLike` view without type assertions. */
export function toContractLike(value: unknown): ContractLike {
  if (!isRecord(value)) return {};
  return {
    id: optStr(value.id),
    kind: optStr(value.kind),
    passengerName: optStr(value.passengerName),
    elementSymbol: optStr(value.elementSymbol),
    elementQuantity: optNum(value.elementQuantity),
    destinationSystemId: optStr(value.destinationSystemId),
    originSystemId: optStr(value.originSystemId),
    bidCredits: optNum(value.bidCredits),
    title: optStr(value.title),
  };
}

export function contractSubject(contract: ContractLike): string {
  if (contract.kind === 'passenger') return `passenger ${contract.passengerName ?? 'unknown'}`;
  return `${contract.elementQuantity ?? 0} ${elementLabel(contract.elementSymbol ?? '')}`;
}

export function place(entry: RawLogEntry, names: LogNames): string {
  return entry.context ? names.system(entry.context.locationId) : 'the system';
}

export function bodyName(entry: RawLogEntry, names: LogNames): string {
  const id = entry.context?.selectedBodyId;
  return id ? names.body(id) : 'the body';
}

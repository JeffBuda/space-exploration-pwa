import { IS_LEGAL_ACTION } from '@/pybot/check/names';
import { PYBOT_LIMITS } from '@/pybot/limits';
import { findQuery, queryNames } from '@/pybot/queries/spec';
import { DEFERRED_VERBS, VERB_SPECS } from '@/pybot/verbs/table';
import { IS_LEGAL_ACTION_COST } from '@/pybot/vm/legalAction';

/** Relative to the IDE page (`<base>pybot-ide/`), so every bundle links to its own docs. */
export const DOCS_BASE_URL = '../pybot-docs/';
export const LANGUAGE_DOCS_URL = `${DOCS_BASE_URL}LANGUAGE/`;
export const API_DOCS_URL = `${DOCS_BASE_URL}API/`;

export interface CommandReferenceEntry {
  readonly name: string;
  readonly signature: string;
  readonly params: readonly string[];
  readonly deferred: boolean;
}

export interface QueryReferenceEntry {
  readonly name: string;
  readonly signature: string;
  readonly params: readonly string[];
  readonly cost: number;
}

export interface HelperReferenceEntry {
  readonly name: string;
  readonly signature: string;
  readonly summary: string;
}

export interface GlobalReferenceEntry {
  readonly name: string;
  readonly summary: string;
}

export interface LimitReferenceEntry {
  readonly label: string;
  readonly value: string;
}

function formatSignature(name: string, params: readonly string[]): string {
  return `${name}(${params.join(', ')})`;
}

/** Player command verbs derived directly from `VERB_SPECS` and `DEFERRED_VERBS` so they cannot drift. */
export const COMMAND_REFERENCE: readonly CommandReferenceEntry[] = Object.freeze([
  ...VERB_SPECS.map((spec): CommandReferenceEntry => {
    const params = spec.params.map((param) => `${param.name}: ${param.kind}`);
    return {
      name: spec.name,
      signature: formatSignature(spec.name, params),
      params,
      deferred: false,
    };
  }),
  ...DEFERRED_VERBS.map((name): CommandReferenceEntry => ({
    name,
    signature: `${name}()`,
    params: [],
    deferred: true,
  })),
]);

const IS_LEGAL_ACTION_REFERENCE: QueryReferenceEntry = Object.freeze({
  name: IS_LEGAL_ACTION,
  signature: formatSignature(IS_LEGAL_ACTION, ['action']),
  params: Object.freeze(['action']),
  cost: IS_LEGAL_ACTION_COST,
});

/** Native read-only queries derived directly from `QUERY_SPECS` so they cannot drift, plus `is_legal_action`. */
export const QUERY_REFERENCE: readonly QueryReferenceEntry[] = Object.freeze([
  ...queryNames().map((name): QueryReferenceEntry => {
    const spec = findQuery(name);
    const params = spec?.params ?? [];
    return {
      name,
      signature: formatSignature(name, params),
      params,
      cost: spec?.cost ?? 0,
    };
  }),
  IS_LEGAL_ACTION_REFERENCE,
]);

/** Helper library functions imported explicitly from `pybot.v1`. */
export const HELPER_REFERENCE: readonly HelperReferenceEntry[] = Object.freeze([
  {
    name: 'sort_by',
    signature: 'sort_by(items, fn)',
    summary: 'Returns items sorted by fn(item).',
  },
  {
    name: 'max_by',
    signature: 'max_by(items, fn)',
    summary: 'Returns the item with highest fn(item).',
  },
  {
    name: 'min_by',
    signature: 'min_by(items, fn)',
    summary: 'Returns the item with lowest fn(item).',
  },
  {
    name: 'survey',
    signature: 'survey()',
    summary: 'Scans the current system and bodies.',
  },
  {
    name: 'mine',
    signature: 'mine(symbol, units)',
    summary: 'Mines until holding units of symbol.',
  },
  {
    name: 'trade',
    signature: 'trade(symbol)',
    summary: 'Sells held symbol or buys what fits.',
  },
  {
    name: 'travel',
    signature: 'travel(system_id)',
    summary: 'Plots and warps one hop toward system_id.',
  },
]);

/** Read-only host state records imported from `pybot.v1` (plus persistent `memory`). */
export const GLOBAL_REFERENCE: readonly GlobalReferenceEntry[] = Object.freeze([
  { name: 'ship', summary: 'Phase, location, credits, energy, cargo, route, and hop state.' },
  { name: 'system', summary: 'Current system scan state, bodies, and selected body.' },
  { name: 'universe', summary: 'Known systems and fog-of-war connections.' },
  { name: 'market', summary: 'Whether the port market is open and its current price quotes.' },
  { name: 'contracts', summary: 'Available, active, and expired contract notices.' },
  { name: 'loans', summary: 'Active bank loans and available loan offers.' },
  { name: 'probes', summary: 'Owned probe tiers, active probes, and probe notices.' },
  { name: 'codex', summary: 'Discovered lore and codex entries.' },
  { name: 'minigame', summary: 'Active minigame identifier and status.' },
  { name: 'clock', summary: 'Game clock and runner timing state.' },
  { name: 'legal', summary: 'List of command verb names that are legal right now.' },
  { name: 'memory', summary: 'Persistent per-script JSON dict (up to 64 KB).' },
]);

/** Enforced Python v1 runtime and source limits derived from `PYBOT_LIMITS`. */
export const LIMIT_REFERENCE: readonly LimitReferenceEntry[] = Object.freeze([
  { label: 'Instructions per run', value: PYBOT_LIMITS.instructions.toLocaleString('en-US') },
  { label: 'Max call depth', value: String(PYBOT_LIMITS.callDepth) },
  { label: 'Memory limit', value: `${PYBOT_LIMITS.memoryBytes / 1024} KB` },
  { label: 'Source size limit', value: `${PYBOT_LIMITS.maxSourceChars / 1024} KB` },
  { label: 'Max lines', value: String(PYBOT_LIMITS.maxLines) },
  { label: 'Max line length', value: `${PYBOT_LIMITS.maxLineChars} chars` },
  { label: 'Max block depth', value: String(PYBOT_LIMITS.maxBlockDepth) },
  { label: 'Max bracket depth', value: String(PYBOT_LIMITS.maxBracketDepth) },
  { label: 'Print lines kept', value: String(PYBOT_LIMITS.printLines) },
  { label: 'Print line length', value: `${PYBOT_LIMITS.printLineChars} chars` },
  { label: 'Allocations per run', value: PYBOT_LIMITS.allocations.toLocaleString('en-US') },
  { label: 'Copied elements per run', value: PYBOT_LIMITS.copiedElements.toLocaleString('en-US') },
]);

import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { hostScope, type HostInput } from './hostScope';
import { recordValue, NONE, type RecordFields, type Value } from '../vm/values';

/**
 * Charter S3-1, structure (API.md section 2, SAFETY.md T5): every value a host scope returns is a tree of Value
 * variants, every record in it is frozen, and no node in it is a reference into GameState or the observation it was built
 * from. Behaviours: all ten globals, and every record, list, tuple, dict and view nested in them, pass the walk.
 * Hostile (the walker itself): a node that is not a Value, a record that is not frozen, a dict key that is not str or
 * int, and a node that shares its object with GameState each fail the walk. Oracle: the walk's own violation list.
 */

const RUNNER = { offlineSeconds: 0, runCount: 0 };
const HOST_NAMES = [
  'ship',
  'system',
  'universe',
  'market',
  'contracts',
  'loans',
  'probes',
  'codex',
  'minigame',
  'clock',
] as const;
const VALUE_TYPES = new Set([
  'None',
  'bool',
  'int',
  'float',
  'str',
  'list',
  'tuple',
  'dict',
  'view',
  'function',
  'builtin',
  'range',
  'iterator',
  'module',
  'record',
]);

function started(): GameState {
  return gameReducer(createInitialGameState('sol-prime-001'), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

function transitOf(state: GameState): GameState {
  const hop = {
    fromNodeId: state.currentLocationId,
    toNodeId: 'x',
    remainingSeconds: 4,
    energyCost: 1,
  };
  return { ...state, gamePhase: 'IN_TRANSIT' as const, activeHop: hop };
}

const FIXTURES: readonly (readonly [string, GameState])[] = (() => {
  const base = started();
  return [
    ['a fresh install', base],
    ['a ship in transit with a hop', transitOf(base)],
    ['a ship with cargo', { ...base, cargo: { ...base.cargo, Fe: 2 } }],
  ];
})();

function inputOf(state: GameState): HostInput {
  return { observation: observe(state, REGISTRY), runner: RUNNER, map: { systems: [], lanes: [] } };
}

/** Every object reachable from a root: arrays, plain objects, maps and sets, each once. */
function reachableObjects(root: unknown): Set<object> {
  const found = new Set<object>();
  const pending: unknown[] = [root];
  while (pending.length > 0) {
    const item = pending.pop();
    if (typeof item === 'object' && item !== null && !found.has(item)) {
      found.add(item);
      pending.push(...childrenOf(item));
    }
  }
  return found;
}

function childrenOf(item: object): unknown[] {
  if (item instanceof Map) {
    return [...item.keys(), ...item.values()];
  }
  if (item instanceof Set) {
    return [...item];
  }
  return Object.values(item);
}

/**
 * The problems with one value tree: non-Value nodes, unfrozen records, bad dict keys and any object the value shares with
 * `forbidden`. Each problem is a short path and a reason. A cycle is reported once rather than followed forever.
 */
function treeViolations(root: unknown, forbidden: ReadonlySet<object>): string[] {
  const violations: string[] = [];
  const seen = new Set<unknown>();
  const visit = (node: unknown, path: string): void => {
    if (typeof node !== 'object' || node === null || !('type' in node)) {
      violations.push(`${path}: not a Value`);
      return;
    }
    if (seen.has(node)) {
      return;
    }
    seen.add(node);
    if (forbidden.has(node)) {
      violations.push(`${path}: shares an object with GameState`);
    }
    const type = String(node.type);
    if (!VALUE_TYPES.has(type)) {
      violations.push(`${path}: unknown Value type ${type}`);
      return;
    }
    if (type === 'record') {
      if (!Object.isFrozen(node)) {
        violations.push(`${path}: record is not frozen`);
      }
      visitFields(node, path, visit, violations, forbidden);
    }
    visitChildren(node, path, visit, violations, forbidden);
  };
  visit(root, '$');
  return violations;
}

function visitFields(
  record: object,
  path: string,
  visit: (node: unknown, path: string) => void,
  violations: string[],
  forbidden: ReadonlySet<object>
): void {
  const fields: unknown = Reflect.get(record, 'fields');
  if (!(fields instanceof Map) || forbidden.has(fields)) {
    violations.push(`${path}: fields are not a Map of their own`);
    return;
  }
  for (const [key, child] of fields) {
    if (typeof key !== 'string') {
      violations.push(`${path}.fields: key ${String(key)} is not a str`);
    }
    visit(child, `${path}.${String(key)}`);
  }
}

/** PB-136: a dict key is a str or an int, so a float key such as 1.5 is not one. */
function isPythonKey(key: unknown): boolean {
  return typeof key === 'string' || (typeof key === 'number' && Number.isInteger(key));
}

const ARRAY_TYPES = new Set(['list', 'tuple', 'iterator']);
const MAP_TYPES = new Set(['dict', 'view']);

function visitChildren(
  node: { readonly type: unknown },
  path: string,
  visit: (node: unknown, path: string) => void,
  violations: string[],
  forbidden: ReadonlySet<object>
): void {
  if (ARRAY_TYPES.has(String(node.type))) {
    visitItems(node, path, visit, violations, forbidden);
  }
  if (MAP_TYPES.has(String(node.type))) {
    visitEntries(node, path, visit, violations, forbidden);
  }
}

function visitItems(
  node: object,
  path: string,
  visit: (node: unknown, path: string) => void,
  violations: string[],
  forbidden: ReadonlySet<object>
): void {
  const items: unknown = Reflect.get(node, 'items');
  if (!Array.isArray(items)) {
    violations.push(`${path}: items are not an array`);
    return;
  }
  if (forbidden.has(items)) {
    violations.push(`${path}: items share an array with GameState`);
  }
  items.forEach((child: unknown, index: number) => {
    visit(child, `${path}[${index}]`);
  });
}

function visitEntries(
  node: object,
  path: string,
  visit: (node: unknown, path: string) => void,
  violations: string[],
  forbidden: ReadonlySet<object>
): void {
  const entries: unknown = Reflect.get(node, 'entries');
  if (!(entries instanceof Map) || forbidden.has(entries)) {
    violations.push(`${path}: entries are not a Map of their own`);
    return;
  }
  for (const [key, child] of entries) {
    if (!isPythonKey(key)) {
      violations.push(`${path}: dict key is not a str or int`);
    }
    visit(child, `${path}[${String(key)}]`);
  }
}

function violationsOfHost(state: GameState): string[] {
  const input = inputOf(state);
  const forbidden = reachableObjects({ state, observation: input.observation });
  const host = hostScope(input);
  return HOST_NAMES.flatMap((name) => {
    const value = host(name);
    return value === undefined ? [`${name}: not built`] : treeViolations(value, forbidden);
  });
}

describe('charter S3-1 structure: every host value is a tree of Value variants', () => {
  it.each(FIXTURES)('walks every host global of %s with no violation', (_label, state) => {
    expect(violationsOfHost(state)).toEqual([]);
  });

  it('builds all ten host globals, so the walk covers each of them', () => {
    const host = hostScope(inputOf(started()));
    expect(HOST_NAMES.filter((name) => host(name) === undefined)).toEqual([]);
  });
});

describe('charter S3-1 structure: the walker itself fails what it should', () => {
  const nothingForbidden = new Set<object>();

  it('reports a node that is not a Value', () => {
    expect(treeViolations({ kind: 'x' }, nothingForbidden)).toEqual(['$: not a Value']);
  });

  it('reports a node whose type is not one of the Value variants', () => {
    expect(treeViolations({ type: 'state' }, nothingForbidden)).toEqual([
      '$: unknown Value type state',
    ]);
  });

  it('reports a record that is not frozen', () => {
    const fields: RecordFields = new Map([['credits', { type: 'int', value: 1 }]]);
    const loose = { type: 'record', name: 'ship', fields };
    expect(treeViolations(loose, nothingForbidden)).toEqual(['$: record is not frozen']);
  });

  it('accepts a frozen record and reports nothing for it', () => {
    const fields: RecordFields = new Map([['credits', { type: 'int', value: 1 }]]);
    expect(treeViolations(recordValue('ship', fields), nothingForbidden)).toEqual([]);
  });

  it('reports a field nested in a record that is not a Value', () => {
    const loose = Object.freeze({
      type: 'record',
      name: 'ship',
      fields: new Map<string, unknown>([['credits', { value: 1 }]]),
    });
    expect(treeViolations(loose, nothingForbidden)).toEqual(['$.credits: not a Value']);
  });

  it('reports a dict key that is neither str nor int', () => {
    const bad = { type: 'dict', entries: new Map<unknown, Value>([[1.5, NONE]]) };
    expect(treeViolations(bad, nothingForbidden)).toEqual(['$: dict key is not a str or int']);
  });

  it('reports a dict whose entries are a plain object rather than a Map', () => {
    expect(treeViolations({ type: 'dict', entries: {} }, nothingForbidden)).toEqual([
      '$: entries are not a Map of their own',
    ]);
  });

  it('reports a list whose items are not an array', () => {
    expect(treeViolations({ type: 'list', items: 'ab' }, nothingForbidden)).toEqual([
      '$: items are not an array',
    ]);
  });

  it('reports a node that shares its object with GameState', () => {
    const state = started();
    const shared = { type: 'list', items: state.activeContracts };
    expect(treeViolations(shared, reachableObjects(state))).toEqual([
      '$: items share an array with GameState',
    ]);
  });

  it('reports a record whose fields Map is one that GameState holds', () => {
    const fields: RecordFields = new Map([['credits', { type: 'int', value: 1 }]]);
    const wrapped = recordValue('ship', fields);
    expect(treeViolations(wrapped, new Set<object>([fields]))).toEqual([
      '$: fields are not a Map of their own',
    ]);
  });

  it('stops at a cycle rather than walking it forever', () => {
    const items: unknown[] = [];
    const cyclic = { type: 'list', items };
    items.push(cyclic);
    expect(treeViolations(cyclic, nothingForbidden)).toEqual([]);
  });
});

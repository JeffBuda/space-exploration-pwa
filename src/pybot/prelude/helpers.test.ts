import { describe, expect, it } from 'vitest';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { BASE, make, SOL_BODY, SOL_NEIGHBORS } from '@/test/phaseStates';
import { assertAccepted, assertRejected } from '../../../tests/pybot/support/checkAssert';
import {
  hostInputOf,
  returnedCommand,
  returning,
  runWithState,
} from '../../../tests/pybot/support/helperHost';
import { emptyMemory } from '../vm/memory';
import { seededRandom } from '../vm/random/mersenne';
import { runProgram, type RunReport } from '../vm/run';
import { listValue, strValue, type Value } from '../vm/values';
import { hostOf } from '../host/hostScope';
import { HOLD_LIMIT_UNITS } from '@/playkit/autopilot/trading';
import { PRELUDE_SOURCE } from './helpers.generated';

/**
 * Charter S3-4, the v1 helper library (API.md section 4, LANGUAGE.md section 4, PB-060, PB-144).
 * Behaviours: `survey`, `mine`, `trade`, `travel` return the next legal command or None;
 * `sort_by`, `max_by`, `min_by` follow Python's rules; helpers read only their own namespace;
 * private helpers are not importable; the library is a valid PyBot program.
 */

const HERE = BASE.currentLocationId;
const SOL_BODIES = observe(BASE, REGISTRY).bodies;

const notScannedHere = (): Partial<typeof BASE> => ({
  scannedSystemIds: BASE.scannedSystemIds.filter((id) => id !== HERE),
});

const hubScanned = (scannedBodyIds: readonly string[] = []) =>
  make({
    gamePhase: 'STAR_SYSTEM_HUB',
    scannedSystemIds: [...new Set([...BASE.scannedSystemIds, HERE])],
    scannedBodyIds: [...scannedBodyIds],
    selectedBodyId: null,
  });

const memoryEntry = (report: RunReport, key: string): Value | undefined =>
  report.memory.type === 'dict' ? report.memory.entries.get(key) : undefined;

/** Runs a script that stores one value in memory and returns nothing, then reads that value back. */
function storedValue(body: string, key = 'out'): Value | undefined {
  const source = [
    'from pybot.v1 import memory, sort_by, max_by, min_by',
    '',
    body,
    '',
    'def main():',
    `    memory["${key}"] = result()`,
    '    return None',
    '',
  ].join('\n');
  const report = runProgram(assertAccepted(source), seededRandom(0), emptyMemory());
  expect(report.outcome.status, JSON.stringify(report.outcome)).toBe('returned');
  return memoryEntry(report, key);
}

describe('charter S3-4: sort_by, max_by and min_by follow Python', () => {
  it('sort_by is stable: equal keys keep their order', () => {
    const value = storedValue(
      'def size(text):\n    return len(text)\n\ndef result():\n    return sort_by(["bb", "a", "cc", "d"], size)'
    );
    expect(value).toEqual(listValue(['a', 'd', 'bb', 'cc'].map(strValue)));
  });

  it('sort_by of an empty list is an empty list', () => {
    const value = storedValue(
      'def size(text):\n    return len(text)\n\ndef result():\n    return sort_by([], size)'
    );
    expect(value).toEqual(listValue([]));
  });

  it('max_by keeps the first of equal winners', () => {
    const value = storedValue(
      'def size(text):\n    return len(text)\n\ndef result():\n    return max_by(["ab", "cd", "e"], size)'
    );
    expect(value).toEqual(strValue('ab'));
  });

  it('min_by picks the smallest key', () => {
    const value = storedValue(
      'def size(text):\n    return len(text)\n\ndef result():\n    return min_by(["abc", "d", "ef", "g"], size)'
    );
    expect(value).toEqual(strValue('d'));
  });

  it('max_by and min_by of an empty list are None', () => {
    const top = storedValue(
      'def size(text):\n    return len(text)\n\ndef result():\n    return max_by([], size)'
    );
    const bottom = storedValue(
      'def size(text):\n    return len(text)\n\ndef result():\n    return min_by([], size)'
    );
    expect(top).toEqual({ type: 'None' });
    expect(bottom).toEqual({ type: 'None' });
  });
});

describe('charter S3-4: survey() asks for the next scan, orbit or return', () => {
  it('scans the system first, in the hub, while it is unscanned', () => {
    const state = make({ gamePhase: 'STAR_SYSTEM_HUB', ...notScannedHere() });
    expect(returnedCommand(runWithState(returning('survey()'), state))).toBe('scan_system()');
  });

  it('orbits the first unscanned body once the system is scanned', () => {
    const first = SOL_BODIES[0]?.id ?? '';
    expect(returnedCommand(runWithState(returning('survey()'), hubScanned()))).toBe(
      `orbit(${first})`
    );
  });

  it('scans the selected body while the ship orbits it', () => {
    const first = SOL_BODIES[0]?.id ?? '';
    const state = make({
      gamePhase: 'ORBITING_BODY',
      scannedSystemIds: [...BASE.scannedSystemIds, HERE],
      selectedBodyId: first,
      scannedBodyIds: [],
    });
    expect(returnedCommand(runWithState(returning('survey()'), state))).toBe(`scan_body(${first})`);
  });

  it('returns to the system once the selected body is scanned, so the next body can be reached', () => {
    const [first] = SOL_BODIES.map((body) => body.id);
    const state = make({
      gamePhase: 'ORBITING_BODY',
      scannedSystemIds: [...BASE.scannedSystemIds, HERE],
      selectedBodyId: first ?? null,
      scannedBodyIds: [first ?? ''],
    });
    expect(returnedCommand(runWithState(returning('survey()'), state))).toBe('back_to_system()');
  });

  it('is None once every body is scanned', () => {
    const everyBody = SOL_BODIES.map((body) => body.id);
    expect(returnedCommand(runWithState(returning('survey()'), hubScanned(everyBody)))).toBe(
      'none'
    );
  });
});

describe('charter S3-4: mine() and trade()', () => {
  it('is None in the hub once the hold holds the units asked for', () => {
    const state = make({ ...hubScanned(), cargo: { [SOL_BODY.body.minableElements[0] ?? '']: 3 } });
    const symbol = SOL_BODY.body.minableElements[0] ?? '';
    expect(returnedCommand(runWithState(returning(`mine("${symbol}", 3)`), state))).toBe('none');
  });

  it('takes off when the hold is full and the ship is landed', () => {
    const symbol = SOL_BODY.body.minableElements[0] ?? '';
    const state = make({
      gamePhase: 'LANDED_MINING',
      currentLocationId: SOL_BODY.systemId,
      selectedBodyId: SOL_BODY.body.id,
      scannedBodyIds: [SOL_BODY.body.id],
      cargo: { [symbol]: 3 },
    });
    expect(returnedCommand(runWithState(returning(`mine("${symbol}", 3)`), state))).toBe(
      'take_off()'
    );
  });

  it('selects the element on the landed body via select_mining_element, then waits while it mines', () => {
    const symbol = SOL_BODY.body.minableElements[0] ?? '';
    const landed = make({
      gamePhase: 'LANDED_MINING',
      currentLocationId: SOL_BODY.systemId,
      selectedBodyId: SOL_BODY.body.id,
      scannedBodyIds: [SOL_BODY.body.id],
      miningElement: null,
    });
    expect(returnedCommand(runWithState(returning(`mine("${symbol}", 3)`), landed))).toBe(
      `select_mining_element(${symbol})`
    );
    const mining = { ...landed, miningElement: symbol };
    expect(returnedCommand(runWithState(returning(`mine("${symbol}", 3)`), mining))).toBe('none');
  });

  it('takes off when the landed body has no such element', () => {
    const state = make({
      gamePhase: 'LANDED_MINING',
      currentLocationId: SOL_BODY.systemId,
      selectedBodyId: SOL_BODY.body.id,
      scannedBodyIds: [SOL_BODY.body.id],
    });
    expect(returnedCommand(runWithState(returning('mine("Zz", 3)'), state))).toBe('take_off()');
  });

  it('lands on the scanned body it orbits when that body holds the element', () => {
    const symbol = SOL_BODY.body.minableElements[0] ?? '';
    const state = make({
      gamePhase: 'ORBITING_BODY',
      currentLocationId: SOL_BODY.systemId,
      selectedBodyId: SOL_BODY.body.id,
      scannedBodyIds: [SOL_BODY.body.id],
    });
    expect(returnedCommand(runWithState(returning(`mine("${symbol}", 3)`), state))).toBe('land()');
  });

  it('orbits a scanned body in the hub that has the element', () => {
    const symbol = SOL_BODY.body.minableElements[0] ?? '';
    const state = make({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: SOL_BODY.systemId,
      scannedSystemIds: [...new Set([...BASE.scannedSystemIds, SOL_BODY.systemId])],
      scannedBodyIds: [SOL_BODY.body.id],
      selectedBodyId: null,
    });
    expect(returnedCommand(runWithState(returning(`mine("${symbol}", 3)`), state))).toBe(
      `orbit(${SOL_BODY.body.id})`
    );
  });

  it('trade() sells the held units when the port quotes them', () => {
    const symbol = 'Fe';
    const state = make({ gamePhase: 'SPACEPORT_MARKET', cargo: { [symbol]: 4 } });
    const observation = {
      ...observe(state, REGISTRY),
      market: [{ symbol, atomicNumber: 26, bid: 5, ask: 9 }],
    };
    const report = runProgram(
      assertAccepted(returning(`trade("${symbol}")`)),
      seededRandom(0),
      emptyMemory(),
      hostOf({ ...hostInputOf(state), observation })
    );
    expect(returnedCommand(report)).toBe(`sell(${symbol}, 4)`);
  });

  it('trade() buys only as many units as the hold has room for, the engine hold limit', () => {
    const symbol = 'Fe';
    const state = make({
      gamePhase: 'SPACEPORT_MARKET',
      cargo: { Au: HOLD_LIMIT_UNITS - 2 },
      credits: 1000,
    });
    const observation = {
      ...observe(state, REGISTRY),
      market: [{ symbol, atomicNumber: 26, bid: 5, ask: 9 }],
    };
    const report = runProgram(
      assertAccepted(returning(`trade("${symbol}")`)),
      seededRandom(0),
      emptyMemory(),
      hostOf({ ...hostInputOf(state), observation })
    );
    expect(returnedCommand(report)).toBe('buy(Fe, 2)');
  });

  it('trade() is None while the market is not open and cannot be entered from here', () => {
    const state = make({ gamePhase: 'STAR_SYSTEM_HUB' });
    expect(returnedCommand(runWithState(returning('trade("Fe")'), state))).toBe('none');
  });
});

describe('charter S3-4: travel() plots, warps, tolls and discoveries', () => {
  const target = SOL_NEIGHBORS[0] ?? '';

  it('is None once the ship is at the target system', () => {
    const state = hubScanned();
    expect(returnedCommand(runWithState(returning(`travel("${HERE}")`), state))).toBe('none');
  });

  it('is None for a system the map does not know, as for a missing one', () => {
    const state = hubScanned();
    expect(returnedCommand(runWithState(returning('travel("no-such-system")'), state))).toBe(
      'none'
    );
  });

  it('plots the first leg of the route to a direct neighbour', () => {
    const state = make({ ...hubScanned(), activeRoute: [] });
    expect(getDirectNeighborIds(HERE, BASE.universeEdges)).toContain(target);
    expect(returnedCommand(runWithState(returning(`travel("${target}")`), state))).toBe(
      `plot_route(${target})`
    );
  });

  it('warps along the plotted leg when it is the next hop and energy allows', () => {
    const state = make({
      ...hubScanned(),
      activeRoute: [target],
      currentEnergy: BASE.maxEnergy,
    });
    expect(returnedCommand(runWithState(returning(`travel("${target}")`), state))).toBe('warp()');
  });

  it('clears a plotted route that does not start with the next hop', () => {
    const other = SOL_NEIGHBORS.find((id) => id !== target) ?? '';
    const state = make({ ...hubScanned(), activeRoute: [other] });
    expect(returnedCommand(runWithState(returning(`travel("${target}")`), state))).toBe(
      'clear_route()'
    );
  });

  it('is None while the ship is in transit', () => {
    const state = make({
      gamePhase: 'IN_TRANSIT',
      activeRoute: [],
      activeHop: { fromNodeId: HERE, toNodeId: target, remainingSeconds: 60, energyCost: 5 },
    });
    expect(returnedCommand(runWithState(returning(`travel("${target}")`), state))).toBe('none');
  });

  it('acknowledges a pirate toll before anything else', () => {
    const state = make({ gamePhase: 'PIRATE_LOSS' });
    expect(returnedCommand(runWithState(returning(`travel("${target}")`), state))).toBe(
      'acknowledge_toll()'
    );
  });

  it('closes a pending discovery before it travels', () => {
    const state = make({
      ...hubScanned(),
      lastDiscovery: { symbol: 'Fe', atomicNumber: 26, source: 'MINING' },
    });
    expect(returnedCommand(runWithState(returning(`travel("${target}")`), state))).toBe(
      'close_discovery()'
    );
  });
});

describe('charter S3-4: a fault inside the library is reported where the script called it', () => {
  it('reports a comparison fault inside sort_by at the script line that called sort_by', () => {
    const source = [
      'from pybot.v1 import sort_by',
      '',
      'def identity(item):',
      '    return item',
      '',
      'def main():',
      '    return sort_by([1, "a"], identity)',
      '',
    ].join('\n');
    const report = runProgram(assertAccepted(source), seededRandom(0), emptyMemory());
    expect(report.outcome.status).toBe('raised');
    if (report.outcome.status !== 'raised') {
      throw new Error('unreachable: the assertion above failed');
    }
    expect(report.outcome.error.kind).toBe('TypeError');
    expect(report.outcome.error.span.line).toBe(7);
    expect(report.outcome.error.trace.map((line) => line.name)).toEqual(['main', 'sort_by']);
  });
});

describe('charter S3-4: the library is its own namespace, and its privates stay private', () => {
  it('reads its own next_hop, not a def of the same name in the script', () => {
    const target = SOL_NEIGHBORS[0] ?? '';
    const source = [
      'from pybot.v1 import travel',
      '',
      'def next_hop(system_id):',
      '    return None',
      '',
      'def main():',
      `    return travel("${target}")`,
      '',
    ].join('\n');
    const state = make({ ...hubScanned(), activeRoute: [] });
    const report = runProgram(
      assertAccepted(source),
      seededRandom(0),
      emptyMemory(),
      hostOf(hostInputOf(state))
    );
    expect(returnedCommand(report)).toBe(`plot_route(${target})`);
  });

  it('refuses a private helper in an import line, since it is not a member of pybot', () => {
    const diagnostics = assertRejected(
      'from pybot.v1 import _quote\n\ndef main():\n    return None\n'
    );
    expect(diagnostics.length).toBeGreaterThan(0);
  });

  it('reads a helper through the module alias after import pybot.v1 as v1', () => {
    const source = [
      'import pybot.v1 as v1',
      'from pybot.v1 import memory',
      '',
      'def size(text):',
      '    return len(text)',
      '',
      'def main():',
      '    memory["out"] = v1.max_by(["a", "bbb"], size)',
      '    return None',
      '',
    ].join('\n');
    const report = runProgram(assertAccepted(source), seededRandom(0), emptyMemory());
    expect(report.outcome.status, JSON.stringify(report.outcome)).toBe('returned');
    expect(memoryEntry(report, 'out')).toEqual(strValue('bbb'));
  });
});

describe('charter S3-4: the library is a valid PyBot program', () => {
  const preludeImports = [
    'from pybot.v1 import (',
    '    acknowledge_toll, back_to_system, buy, clear_route, close_discovery,',
    '    enter_market, land, leave_market, legal, market, next_hop, orbit,',
    '    plot_route, scan_body, scan_system, select_mining_element, sell,',
    '    ship, system, take_off, warp,',
    ')',
  ].join('\n');
  const asScript = `${preludeImports}\n${PRELUDE_SOURCE}\ndef main():\n    return None\n`;

  it('passes Check when a script imports every helper it needs', () => {
    expect(assertAccepted(asScript).module.body.length).toBeGreaterThan(0);
  });

  it('is only defs, so no top-level statement runs when the library is imported', () => {
    const body = assertAccepted(asScript).module.body;
    const library = body.slice(1, -1);
    expect(library.length).toBeGreaterThan(0);
    expect(library.every((statement) => statement.kind === 'FunctionDef')).toBe(true);
  });
});

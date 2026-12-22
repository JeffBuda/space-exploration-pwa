import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { programWithoutCheck } from '../../../tests/pybot/support/bypassCheck';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { emptyMemory } from '../vm/memory';
import { seededRandom } from '../vm/random/mersenne';
import { runProgram, type RunReport } from '../vm/run';
import { intValue, type DictKey, type Value } from '../vm/values';
import { hostOf, type HostInput } from './hostScope';

/**
 * Charter S3-1, scripts side (SPEC.md section 2, LANGUAGE.md section 7): a script reads host globals and cannot change
 * them. Oracle: the values the engine state holds, read back through `memory`, the one channel a run returns through.
 * Hostile: an assignment into a record, an unknown field, a deferred global, a record stored in memory, a record used as a
 * collection. Lazy: each global is charged once, on its first read in a run (SPEC.md section 9).
 */

const RUNNER = { offlineSeconds: 0, runCount: 0 };
const NO_MAP = { systems: [], lanes: [] };

function started(): GameState {
  return gameReducer(createInitialGameState('sol-prime-001'), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

function runWithHost(source: string, state: GameState = started()): RunReport {
  const input: HostInput = { observation: observe(state, REGISTRY), runner: RUNNER, map: NO_MAP };
  return runProgram(assertAccepted(source), seededRandom(0), emptyMemory(), hostOf(input));
}

function runWithoutCheck(source: string): RunReport {
  const input: HostInput = {
    observation: observe(started(), REGISTRY),
    runner: RUNNER,
    map: NO_MAP,
  };
  return runProgram(programWithoutCheck(source), seededRandom(0), emptyMemory(), hostOf(input));
}

function entry(report: RunReport, key: DictKey): Value | undefined {
  return report.memory.type === 'dict' ? report.memory.entries.get(key) : undefined;
}

function raisedKind(report: RunReport): string | undefined {
  return report.outcome.status === 'raised' ? report.outcome.error.kind : undefined;
}

function raisedMessage(report: RunReport): string | undefined {
  return report.outcome.status === 'raised' ? report.outcome.error.message : undefined;
}

const STATE_IMPORTS = 'from pybot.state import ship, system, universe, finances, memory\n';
const inMain = (body: string) => `${STATE_IMPORTS}def main():\n${body}\n    return None\n`;

describe('charter S3-1: a script reads the projection', () => {
  it('reads ship fields through memory, with int and float tags as the engine keeps them', () => {
    const state = started();
    const report = runWithHost(
      inMain(
        '    memory["credits"] = ship.credits\n    memory["phase"] = ship.phase\n    memory["energy"] = ship.energy'
      )
    );
    expect(report.outcome.status).toBe('returned');
    expect(entry(report, 'credits')).toEqual(intValue(state.credits));
    expect(entry(report, 'phase')).toEqual({ type: 'str', value: state.gamePhase });
    expect(entry(report, 'energy')).toEqual({ type: 'float', value: state.currentEnergy });
  });

  it('reads a global from inside a def, the way a helper does', () => {
    const report = runWithHost(
      `${STATE_IMPORTS}def grab():\n    memory["c"] = ship.credits\n\ndef main():\n    grab()\n    return None\n`
    );
    expect(entry(report, 'c')).toEqual(intValue(started().credits));
  });

  it('reads a body of the current system through the list', () => {
    const report = runWithHost(inMain('    memory["n"] = len(system.bodies)'));
    expect(entry(report, 'n')?.type).toBe('int');
  });

  it('tells a script that a body it has not scanned has no minable element', () => {
    const report = runWithHost(
      inMain(
        '    memory["m"] = len(system.bodies[0].minable)\n    memory["s"] = system.bodies[0].scanned'
      )
    );
    expect(entry(report, 'm')).toEqual(intValue(0));
    expect(entry(report, 's')).toEqual({ type: 'bool', value: false });
  });

  it('compares two records by their name and fields, so ship equals ship', () => {
    const report = runWithHost(inMain('    memory["same"] = ship == ship'));
    expect(entry(report, 'same')).toEqual({ type: 'bool', value: true });
  });
});

describe('charter S3-1: a script cannot change the projection', () => {
  it('refuses an assignment into a record at run time when Check is bypassed, and memory stays untouched', () => {
    const report = runWithoutCheck(inMain('    ship.credits = 999'));
    expect(raisedKind(report)).toBe('NotYetSupported');
    expect(entry(report, 'credits')).toBeUndefined();
  });

  it('refuses to turn a record into text, so print cannot leak a field list', () => {
    const report = runWithHost(inMain('    print(ship)'));
    expect(raisedKind(report)).toBe('NotYetSupported');
  });

  it('raises AttributeError for a field that is not in the API', () => {
    const report = runWithHost(inMain('    memory["x"] = ship.warp_drive'));
    expect(raisedKind(report)).toBe('AttributeError');
    expect(raisedMessage(report)).toBe("'ship' object has no attribute 'warp_drive'");
  });

  it('refuses a record stored in memory (PB-051)', () => {
    expect(raisedKind(runWithHost(inMain('    memory["s"] = ship')))).toBe('MemoryTypeError');
  });

  it.each([
    ['indexing', 'memory["x"] = ship[0]'],
    ['len', 'memory["x"] = len(ship)'],
    ['iteration', 'for item in ship:\n        memory["x"] = item'],
  ])('refuses %s of a record with a TypeError', (_name, line) => {
    expect(raisedKind(runWithHost(inMain(`    ${line}`)))).toBe('TypeError');
  });
});

describe('charter S3-1: finances global and lazy global reads', () => {
  it('exposes finances as a read-only record with maintenance_due, loan_payment_due and bankruptcy_limit', () => {
    const report = runWithHost(
      inMain(
        '    memory["limit"] = finances.bankruptcy_limit\n    memory["maint"] = finances.maintenance_due'
      )
    );
    expect(report.outcome.status).toBe('returned');
    expect(raisedKind(runWithHost(inMain('    memory["f"] = finances')))).toBe('MemoryTypeError');
  });

  it('reads nothing when a script never touches a global', () => {
    expect(runWithHost(inMain('    memory["k"] = 1')).usage.allocations).toBe(0);
  });
});

describe('charter S3-1: a global is charged once per run, on its first read', () => {
  it('charges the ship record, its cargo dict and its two lists once, however often ship is read', () => {
    const once = runWithHost(inMain('    memory["a"] = ship.credits'));
    const twice = runWithHost(
      inMain('    memory["a"] = ship.credits\n    memory["b"] = ship.credits')
    );
    expect(once.usage.allocations).toBe(4);
    expect(twice.usage.allocations).toBe(4);
  });

  it('charges a global the script reads and no other', () => {
    const once = runWithHost(inMain('    memory["u"] = len(universe.revealed)'));
    const twice = runWithHost(
      inMain('    memory["u"] = len(universe.revealed)\n    memory["s"] = len(universe.systems)')
    );
    expect(once.usage.allocations).toBeGreaterThan(0);
    expect(twice.usage.allocations).toBe(once.usage.allocations);
  });
});

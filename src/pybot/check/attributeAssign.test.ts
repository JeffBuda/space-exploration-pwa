import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { programWithoutCheck } from '../../../tests/pybot/support/bypassCheck';
import { assertRejected } from '../../../tests/pybot/support/checkAssert';
import { hostOf, type HostInput } from '../host/hostScope';
import { emptyMemory } from '../vm/memory';
import { seededRandom } from '../vm/random/mersenne';
import { runProgram, type RunReport } from '../vm/run';
import { checkSource } from './check';
import { describeDiagnostic } from './diagnostic';

/**
 * Charter S3-1 task 1 (API.md section 2: records are read-only; LANGUAGE.md section 7). Check refuses an assignment whose
 * target is an attribute, with its own code and a plain message that names the attribute, the line and the column.
 * Behaviours: assignment, augmented assignment, a for-loop target and a tuple target that holds an attribute are refused.
 * Non-behaviours: reading an attribute and assigning to an item or a name are still accepted.
 * Hostile: a chain ending in an attribute, as in system.bodies[0].name = "x".
 * Bypass: if Check is skipped, the VM still refuses the same line at run time with NotYetSupported and leaves memory as it was.
 * Oracle: the diagnostic code and text, and the run outcome, read back through the run report.
 */

const inMain = (body: string) =>
  `from pybot.state import ship, system, memory\ndef main():\n${body}\n    return None\n`;

const codesOf = (source: string): readonly string[] =>
  assertRejected(source).map((item) => item.code);

const RUNNER = { offlineSeconds: 0, runCount: 0 };

function started(): GameState {
  return gameReducer(createInitialGameState('sol-prime-001'), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

function runBypassed(source: string): RunReport {
  const input: HostInput = {
    observation: observe(started(), REGISTRY),
    runner: RUNNER,
    map: { systems: [], lanes: [] },
  };
  return runProgram(programWithoutCheck(source), seededRandom(0), emptyMemory(), hostOf(input));
}

describe('charter S3-1 task 1: Check refuses an assignment to an attribute', () => {
  it('refuses ship.credits = 1 inside a def with the attribute code', () => {
    expect(codesOf(inMain('    ship.credits = 1'))).toEqual(['assign.attribute']);
  });

  it('refuses system.bodies[0].name = "x", where the attribute ends a chain', () => {
    expect(codesOf(inMain('    system.bodies[0].name = "x"'))).toEqual(['assign.attribute']);
  });

  it('refuses an augmented assignment to an attribute, as in ship.energy += 1', () => {
    expect(codesOf(inMain('    ship.energy += 1'))).toEqual(['assign.attribute']);
  });

  it('refuses an attribute used as a for-loop target', () => {
    expect(codesOf(inMain('    for ship.credits in [1]:\n        pass'))).toEqual([
      'assign.attribute',
    ]);
  });

  it('refuses an attribute inside a tuple target, as in a, ship.credits = 1, 2', () => {
    expect(codesOf(inMain('    a, ship.credits = 1, 2'))).toEqual(['assign.attribute']);
  });

  it('refuses a top-level attribute assignment, which the top-level rule reports first', () => {
    expect(codesOf('ship.credits = 1\n\ndef main():\n    return None\n')).toEqual([
      'top_level.not_allowed',
    ]);
  });

  it('says in plain English which attribute it is, and where it is', () => {
    const described = assertRejected(inMain('    ship.credits = 1')).map(describeDiagnostic);
    expect(described).toEqual([
      expect.stringMatching(/^Line 3, column 5: You cannot assign to \.credits\. \S/),
    ]);
  });

  it('still accepts a read of an attribute, and an item or name assignment', () => {
    expect(checkSource(inMain('    memory["c"] = ship.credits')).ok).toBe(true);
    expect(checkSource(inMain('    total = ship.credits\n    memory["t"] = total')).ok).toBe(true);
  });
});

describe('charter S3-1 task 1: the run-time refusal still holds if Check is bypassed', () => {
  it('refuses ship.credits = 999 with NotYetSupported and leaves memory as it was', () => {
    const report = runBypassed(inMain('    ship.credits = 999'));
    expect(report.outcome.status).toBe('raised');
    expect(report.outcome.status === 'raised' ? report.outcome.error.kind : '').toBe(
      'NotYetSupported'
    );
    expect(report.memory).toEqual(emptyMemory());
  });

  it('refuses an augmented assignment to an attribute at run time too', () => {
    const report = runBypassed(inMain('    ship.energy += 1'));
    expect(report.outcome.status === 'raised' ? report.outcome.error.kind : '').toBe(
      'NotYetSupported'
    );
  });
});

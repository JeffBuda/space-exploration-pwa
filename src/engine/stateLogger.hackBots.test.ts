import { describe, expect, it } from 'vitest';
import { fleetWorld, seededTestBot } from '@/test/hackBotFixtures';
import type { GameAction, GameState } from './gameStateMachine.types';
import type { HackBotRecord } from './hackBot.types';
import { withStateTransitionLogging, type StateTransitionLogEntry } from './stateLogger';

const FAULT = {
  line: 3,
  trace: 'NameError: x is not defined',
  memorySnapshot: {},
  capturedAtMs: 9,
};
const TICK: GameAction = { type: 'TICK', payload: { deltaMs: 60_000, deltaSeconds: 60 } };

function logged(before: GameState, after: GameState): StateTransitionLogEntry[] {
  const entries: StateTransitionLogEntry[] = [];
  const reducer = withStateTransitionLogging(() => after, {
    clock: () => 1,
    onEntry: (entry) => entries.push(entry),
  });
  reducer(before, TICK);
  return entries;
}

function stateWith(bot: Partial<HackBotRecord>): GameState {
  return fleetWorld([seededTestBot({ hijacked: true, ...bot })]);
}

describe('state logger: hacked freighter faults', () => {
  it('logs a tick in which a hacked freighter newly stops on a fault, naming it', () => {
    const entries = logged(stateWith({}), stateWith({ status: 'FAULT', lastFaultDump: FAULT }));
    expect(entries).toHaveLength(1);
    expect(entries[0]?.stateDiff.hackBots).toEqual({
      prev: { faults: [] },
      next: { faults: [{ id: 'bot-1', name: 'Freighter Bot', line: 3, trace: FAULT.trace }] },
    });
  });

  it('does not log a tick in which freighters only move or trade', () => {
    const entries = logged(stateWith({}), stateWith({ nodeId: 'alpha-ring-port', turnsRun: 4 }));
    expect(entries).toEqual([]);
  });

  it('does not log a freighter that was already faulted, or one the player has not hacked', () => {
    const faulted = stateWith({ status: 'FAULT', lastFaultDump: FAULT });
    expect(
      logged(faulted, {
        ...faulted,
        hackBots: [{ ...faulted.hackBots?.[0], turnsRun: 1 } as HackBotRecord],
      })
    ).toEqual([]);
    const unhacked = stateWith({ hijacked: false, status: 'FAULT', lastFaultDump: FAULT });
    expect(logged(stateWith({ hijacked: false }), unhacked)).toEqual([]);
  });

  it('keeps a diff of the fleet out of an entry whose faults did not change', () => {
    const entries: StateTransitionLogEntry[] = [];
    const before = stateWith({});
    const reducer = withStateTransitionLogging(
      (state) => ({ ...state, hackBots: [{ ...seededTestBot({ hijacked: true }), turnsRun: 2 }] }),
      { clock: () => 1, onEntry: (entry) => entries.push(entry) }
    );
    reducer(before, { type: 'SAVE_ROUTE_SLOT', payload: { slot: 1 } } as GameAction);
    expect(entries[0]?.stateDiff).not.toHaveProperty('hackBots');
  });
});

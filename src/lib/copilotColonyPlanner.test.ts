import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { planCopilotCommand } from './copilotPlanner';
import { parseCopilotCommand } from './shipCopilotParser';
import type { CopilotSession } from './copilotTypes';
import type { GameState } from '@/engine/gameStateMachine.types';

const FIXED_DRAW = (): number => 0.5;

function orbiting(overrides: Partial<GameState> = {}): GameState {
  return buildCopilotState({
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: 'sol-earth',
    scannedBodyIds: ['sol-earth'],
    credits: 10_000,
    ...overrides,
  });
}

function send(
  session: CopilotSession,
  input: string,
  state: GameState = orbiting(),
  nowMs = 0
): { session: CopilotSession; actions: readonly { type: string }[] } {
  const step = submitCopilotInput(session, input, state, nowMs, FIXED_DRAW);
  return { session: step.session, actions: step.actions };
}

describe('colony commands', () => {
  it('list colonies: empty at first', () => {
    const plan = planCopilotCommand({ kind: 'colonies' }, orbiting());
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('No mining colonies yet.');
  });

  it('list colonies: names active colonies with their profit share', () => {
    const state = {
      ...orbiting(),
      colonies: [
        {
          bodyId: 'sol-earth',
          profitSharePct: 12,
          establishedAtElapsedSeconds: 100,
          totalProfitCr: 0,
        },
        {
          bodyId: 'sol-luna',
          profitSharePct: 3,
          establishedAtElapsedSeconds: 200,
          totalProfitCr: 0,
        },
      ],
    };
    const plan = planCopilotCommand({ kind: 'colonies' }, state);
    expect(plan.reply.text).toContain('Earth');
    expect(plan.reply.text).toContain('Luna');
    expect(plan.reply.text).toContain('12% profit share');
    expect(plan.reply.text).toContain('3% profit share');
  });

  it('colony status: an eligible body offers establishment', () => {
    const plan = planCopilotCommand({ kind: 'colony_status' }, orbiting());
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('establish colony');
    expect(plan.reply.text).toContain('500 CR');
  });

  it('colony status: an in-progress establishment shows tier and time to next tier', () => {
    const state = {
      ...orbiting(),
      colonyEstablishments: [
        {
          bodyId: 'sol-earth',
          progressSeconds: 900,
          establishedAtElapsedSeconds: 100,
        },
      ],
    };
    const plan = planCopilotCommand({ kind: 'colony_status' }, state);
    expect(plan.reply.text).toContain('Establishment in progress on Earth');
    expect(plan.reply.text).toContain('1%');
    expect(plan.reply.text).toContain('finish colony');
  });

  it('colony status: an active colony reports its locked-in share', () => {
    const state = {
      ...orbiting(),
      colonies: [
        {
          bodyId: 'sol-earth',
          profitSharePct: 7,
          establishedAtElapsedSeconds: 100,
          totalProfitCr: 0,
        },
      ],
    };
    const plan = planCopilotCommand({ kind: 'colony_status' }, state);
    expect(plan.reply.text).toContain('active mining colony');
    expect(plan.reply.text).toContain('7%');
  });

  it('remove colony: asks to remove an active colony on the orbited body', () => {
    const colony = {
      bodyId: 'sol-earth',
      profitSharePct: 7,
      establishedAtElapsedSeconds: 0,
      totalProfitCr: 0,
    };
    const plan = planCopilotCommand({ kind: 'colony_remove' }, orbiting({ colonies: [colony] }));
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'REMOVE_COLONY', payload: { bodyId: 'sol-earth' } }]);
    expect(plan.summary).toContain('Remove the mining colony');
  });

  it('remove colony: cancels a build under way', () => {
    const build = { bodyId: 'sol-earth', progressSeconds: 100, establishedAtElapsedSeconds: 0 };
    const plan = planCopilotCommand(
      { kind: 'colony_remove' },
      orbiting({ colonyEstablishments: [build] })
    );
    expect(plan.actions).toEqual([{ type: 'REMOVE_COLONY', payload: { bodyId: 'sol-earth' } }]);
    expect(plan.summary).toContain('Cancel the colony build');
  });

  it('remove colony: refuses with nothing to remove or no body in orbit', () => {
    expect(planCopilotCommand({ kind: 'colony_remove' }, orbiting()).blocked).toContain(
      'no mining colony or build'
    );
    expect(planCopilotCommand({ kind: 'colony_remove' }, buildCopilotState()).blocked).toContain(
      'Orbit the body'
    );
  });

  it('colony status: needs a body selected', () => {
    const plan = planCopilotCommand({ kind: 'colony_status' }, buildCopilotState());
    expect(plan.blocked).toContain('Orbit a body');
  });

  it('establish colony: plans the engine action when eligible', () => {
    const plan = planCopilotCommand({ kind: 'colony_establish' }, orbiting());
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'ESTABLISH_COLONY', payload: { bodyId: 'sol-earth' } }]);
  });

  it('establish colony: refuses without a body in orbit', () => {
    const plan = planCopilotCommand({ kind: 'colony_establish' }, buildCopilotState());
    expect(plan.blocked).toContain('Orbit a body');
  });

  it('establish colony: needs no scan first', () => {
    const plan = planCopilotCommand({ kind: 'colony_establish' }, orbiting({ scannedBodyIds: [] }));
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'ESTABLISH_COLONY', payload: { bodyId: 'sol-earth' } }]);
  });

  it('establish colony: refuses when a colony already exists', () => {
    const state = {
      ...orbiting(),
      colonies: [
        {
          bodyId: 'sol-earth',
          profitSharePct: 5,
          establishedAtElapsedSeconds: 100,
          totalProfitCr: 0,
        },
      ],
    };
    const plan = planCopilotCommand({ kind: 'colony_establish' }, state);
    expect(plan.blocked).toContain('already');
  });

  it('finish colony: refuses below the 1% minimum', () => {
    const state = {
      ...orbiting(),
      colonyEstablishments: [
        {
          bodyId: 'sol-earth',
          progressSeconds: 300,
          establishedAtElapsedSeconds: 100,
        },
      ],
    };
    const plan = planCopilotCommand({ kind: 'colony_finish' }, state);
    expect(plan.blocked).toContain('0%');
    expect(plan.blocked).toContain('1%');
    expect(plan.actions).toEqual([]);
  });

  it('finish colony: locks in at 1% after 600 seconds of establishment', () => {
    const state = {
      ...orbiting(),
      colonyEstablishments: [
        {
          bodyId: 'sol-earth',
          progressSeconds: 600,
          establishedAtElapsedSeconds: 100,
        },
      ],
    };
    const plan = planCopilotCommand({ kind: 'colony_finish' }, state);
    expect(plan.blocked).toBeNull();
    expect(plan.actions).toEqual([{ type: 'FINISH_COLONY', payload: { bodyId: 'sol-earth' } }]);
    expect(plan.reply.text).toContain('1%');
  });

  it('list colonies: names every build under way, not only the first', () => {
    const state = {
      ...orbiting(),
      colonyEstablishments: [
        { bodyId: 'sol-earth', progressSeconds: 600, establishedAtElapsedSeconds: 0 },
        { bodyId: 'sol-luna', progressSeconds: 0, establishedAtElapsedSeconds: 0 },
      ],
    };
    const text = planCopilotCommand({ kind: 'colonies' }, state).reply.text;
    expect(text).toContain('Earth');
    expect(text).toContain('Luna');
    expect(text.match(/building/g)).toHaveLength(2);
  });

  it('finish colony: refuses without an establishment', () => {
    const plan = planCopilotCommand({ kind: 'colony_finish' }, orbiting());
    expect(plan.blocked).toContain('No establishment');
  });
});

describe('colony orders through the chat session', () => {
  it('establish colony asks for confirmation first, then runs on yes', () => {
    const asked = send(EMPTY_COPILOT_SESSION, 'establish colony');
    expect(asked.actions).toEqual([]);
    expect(asked.session.pending?.command.kind).toBe('colony_establish');
    const confirmed = send(asked.session, 'yes', orbiting());
    expect(confirmed.actions.map((a) => a.type)).toEqual(['ESTABLISH_COLONY']);
    expect(confirmed.session.pending).toBeNull();
  });

  it('a negation cancels the proposal and runs nothing', () => {
    const asked = send(EMPTY_COPILOT_SESSION, 'establish colony');
    expect(asked.session.pending).not.toBeNull();
    const cancelled = send(asked.session, 'no');
    expect(cancelled.actions).toEqual([]);
    expect(cancelled.session.pending).toBeNull();
  });

  it("don't establish colony never proposes anything", () => {
    const step = send(EMPTY_COPILOT_SESSION, "don't establish colony");
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });

  it('can i build a colony here is answered at once and never proposes', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'can i build a colony here?');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(step.session.messages.at(-1)?.text).toContain('establish colony');
  });
});

describe('colony phrases and replies', () => {
  it('reads the short forms as the list and status commands', () => {
    expect(parseCopilotCommand('colony', orbiting())?.command).toEqual({ kind: 'colony_status' });
    expect(parseCopilotCommand('colony list', orbiting())?.command).toEqual({ kind: 'colonies' });
    expect(parseCopilotCommand('colonies list', orbiting())?.command).toEqual({ kind: 'colonies' });
  });

  it('answers help colony and help colonies with the scanning and mining topic', () => {
    for (const input of ['help colony', 'help colonies']) {
      const proposal = parseCopilotCommand(input, orbiting());
      const reply = planCopilotCommand(proposal?.command ?? { kind: 'help' }, orbiting()).reply
        .text;
      expect(reply, input).not.toContain("don't have");
      expect(reply, input).toContain('colony status');
      expect(reply, input).toContain('establish colony');
    }
  });

  it('lists a build that has not been finished, and names it as unfinished', () => {
    const state = {
      ...orbiting(),
      colonyEstablishments: [
        {
          bodyId: 'sol-luna',
          progressSeconds: 900,
          establishedAtElapsedSeconds: 100,
        },
      ],
    };
    const plan = planCopilotCommand({ kind: 'colonies' }, state);
    expect(plan.reply.text).toContain('Mining colonies:');
    expect(plan.reply.text).toContain('Luna');
    expect(plan.reply.text).toContain('not finished');
  });

  it('colony status of an active colony reports its profit to date', () => {
    const state = {
      ...orbiting(),
      colonies: [
        {
          bodyId: 'sol-earth',
          profitSharePct: 7,
          establishedAtElapsedSeconds: 0,
          totalProfitCr: 2500,
        },
      ],
    };
    const plan = planCopilotCommand({ kind: 'colony_status' }, state);
    expect(plan.reply.text).toContain('7% profit share');
    expect(plan.reply.text).toContain('2,500 CR so far');
  });

  it('colony status of a body that is not yet eligible says what is missing', () => {
    const plan = planCopilotCommand({ kind: 'colony_status' }, orbiting({ credits: 10 }));
    expect(plan.reply.text).toContain('Not yet possible');
    expect(plan.reply.text).toContain('costs 500 CR');
  });

  it('bare colony outside orbit points to the colony list', () => {
    const plan = planCopilotCommand({ kind: 'colony_status' }, buildCopilotState());
    expect(plan.blocked).toContain('colonies');
  });
});

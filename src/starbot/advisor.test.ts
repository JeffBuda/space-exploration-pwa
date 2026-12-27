import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from '@/lib/copilotSession';
import type { HintLevel } from '@/lib/copilotTypes';
import { deepFreeze } from '@/test/deepFreeze';
import { PERF_TESTS } from '@/test/perfBudget';
import { buildCopilotState } from '@/test/copilotFixture';
import { pendingPlanSteps } from '@/test/copilotPlanHelpers';
import { walk } from '@/test/autopilotWalk';
import { COPILOT_ADVISOR, getNextHint } from './advisor';

const LEVELS: readonly HintLevel[] = ['gentle', 'specific', 'explicit'];
const SEEDS = ['sol-prime-001', '53', '136'];

function walked(seed: string, maxSteps = 400): GameState[] {
  const states: GameState[] = [];
  walk(seed, (state) => states.push(state), maxSteps);
  return states;
}

const ALL = SEEDS.flatMap((seed) => walked(seed));

function chat(state: GameState, input: string) {
  return submitCopilotInput(EMPTY_COPILOT_SESSION, input, state, 0, () => 0, COPILOT_ADVISOR);
}

describe('getNextHint', () => {
  it('advises in most states of a real run, at every level', () => {
    const advised = ALL.filter((state) => getNextHint(state, 'gentle') !== null);
    expect(advised.length).toBeGreaterThan(ALL.length / 2);
    for (const state of advised) {
      for (const level of LEVELS) {
        const hint = getNextHint(state, level);
        expect(hint?.level).toBe(level);
        expect(hint?.text.length).toBeGreaterThan(0);
        expect(hint?.rationale?.length).toBeGreaterThan(0);
      }
    }
  });

  it('is deterministic and leaves the state untouched', () => {
    for (const state of ALL.slice(0, 120)) {
      const frozen = deepFreeze(structuredClone(state));
      expect(getNextHint(frozen, 'explicit')).toEqual(getNextHint(frozen, 'explicit'));
    }
  });

  it('keeps the topic across levels and offers a phrase only at the explicit level', () => {
    for (const state of ALL) {
      const [gentle, specific, explicit] = LEVELS.map((level) => getNextHint(state, level));
      expect(specific?.topic).toBe(gentle?.topic);
      expect(explicit?.topic).toBe(gentle?.topic);
      expect(gentle?.suggestedUtterance).toBeUndefined();
      expect(specific?.suggestedUtterance).toBeUndefined();
    }
  });

  it('has nothing to say once the Codex is complete', () => {
    const state = { ...createInitialGameState('done'), gamePhase: 'END_GAME' as const };
    expect(getNextHint(state, 'gentle')).toBeNull();
  });

  it('names only systems the player has revealed', () => {
    for (const state of ALL) {
      const revealed = new Set(state.revealedNodeIds);
      const hidden = Object.values(state.universeNodes)
        .filter((node) => !revealed.has(node.id) && node.name.length > 3)
        .map((node) => node.name);
      for (const level of LEVELS) {
        const text = getNextHint(state, level)?.text ?? '';
        for (const name of hidden) {
          const whole = new RegExp(String.raw`(?<![\w-])${name}(?![\w-])`);
          expect(whole.test(text), `${name} at ${level}`).toBe(false);
        }
      }
    }
  });

  it('names only elements found on scanned bodies when it points at another system', () => {
    for (const state of ALL) {
      const hint = getNextHint(state, 'specific');
      if (!hint?.topic.startsWith('travel:')) continue;
      const nodeId = hint.topic.slice('travel:'.length);
      const known = new Set(
        (state.universeBodies[nodeId] ?? [])
          .filter((body) => state.scannedBodyIds.includes(body.id))
          .flatMap((body) => body.minableElements)
      );
      const mentioned = [...hint.text.matchAll(/\(([A-Z][a-z]?)\)/g)].map((match) => match[1]);
      for (const symbol of mentioned) expect(known.has(symbol), symbol).toBe(true);
    }
  });

  it.runIf(PERF_TESTS)('[perf] answers quickly enough to run on every chat turn', () => {
    const start = performance.now();
    for (const state of ALL) getNextHint(state, 'explicit');
    const perCall = (performance.now() - start) / ALL.length;
    expect(perCall).toBeLessThan(10);
  });
});

describe('advice through the chat', () => {
  it('answers without acting: no action, no state change, at most a plan to approve', () => {
    for (const state of ALL.slice(0, 150)) {
      const before = structuredClone(state);
      const step = chat(state, 'What should I do next?');
      expect(step.actions).toEqual([]);
      expect(
        step.session.pending === null || step.session.pending.command.kind === 'plan_run'
      ).toBe(true);
      expect(state).toEqual(before);
      expect(step.session.messages).toHaveLength(2);
    }
  });

  it('a hint request never proposes anything', () => {
    for (const state of ALL.slice(0, 150)) {
      expect(chat(state, "I'm stuck").session.pending).toBeNull();
    }
  });

  it(
    'offers a phrase that the normal chat path then accepts as a command',
    { timeout: 120_000 },
    () => {
      let offered = 0;
      for (const state of ALL) {
        const reply = chat(state, 'what should i do next').session.messages[1].text;
        const phrase = /Try saying: "(.+)"/.exec(reply)?.[1];
        if (phrase === undefined) continue;
        offered += 1;
        const step = chat(state, phrase);
        const answered = step.session.pending !== null || step.session.messages.length === 2;
        expect(answered, phrase).toBe(true);
        expect(step.session.messages[1].text, phrase).not.toMatch(/not sure|can't do that/i);
      }
      expect(offered).toBeGreaterThan(5);
    }
  );

  it('never executes the suggestion by itself', () => {
    for (const state of ALL.slice(0, 150)) {
      expect(chat(state, 'what should i do next').actions).toEqual([]);
    }
  });
});

describe('finance advice (P-02)', () => {
  const BROKE = -90; // two hours of runway against the -100 bankruptcy limit

  it('in the market, offers to sell the biggest free stack and the chat path accepts it', () => {
    const state = buildCopilotState({
      gamePhase: 'SPACEPORT_MARKET',
      credits: BROKE,
      cargo: { Fe: 5 },
    });
    expect(getNextHint(state, 'explicit')).toMatchObject({
      topic: 'sell-cargo:Fe',
      suggestedUtterance: 'sell 5 Fe',
    });
    const step = chat(state, 'sell 5 Fe');
    expect(step.session.pending).not.toBeNull();
    expect(step.session.messages[1].text).not.toMatch(/not sure|can't do that/i);
  });

  it('at a port short of credits, sequences dock then market before selling', () => {
    const hub = buildCopilotState({ credits: BROKE, cargo: { Fe: 5 } });
    expect(getNextHint(hub, 'explicit')?.suggestedUtterance).toBe('port');
    const welcome = buildCopilotState({
      gamePhase: 'SPACEPORT_WELCOME',
      credits: BROKE,
      cargo: { Fe: 5 },
    });
    expect(getNextHint(welcome, 'explicit')?.suggestedUtterance).toBe('market');
  });

  it('away from a port short of credits, points at the nearest known port', () => {
    const state = buildCopilotState({
      currentLocationId: 'kepler-186',
      credits: BROKE,
      cargo: { Au: 2 },
    });
    const hint = getNextHint(state, 'explicit');
    expect(hint?.topic).toBe('travel:sol');
    expect(hint?.suggestedUtterance).toBe('select Sol');
    expect(hint?.text).toContain('sell your cargo');
  });
});

describe('advice during a minigame (CBS-3)', () => {
  it('offers "roll" for the probe landing, never "land" or "scan"', () => {
    const state = buildCopilotState({
      gamePhase: 'MINIGAME',
      selectedBodyId: 'sol-earth',
      minigames: {
        attempts: {},
        lastAssist: null,
        active: {
          kind: 'MINING_PROBE_LANDER',
          key: 'copilot-test::MINING_PROBE_LANDER::sol-earth|planet::1',
          attempt: 1,
          context: 'sol-earth|planet',
          subject: 'sol-earth',
          traits: { cadence: 'IDLE', onBody: true, routeLocked: false, inTransitFamily: false },
        },
      },
    });
    expect(getNextHint(state, 'explicit')?.suggestedUtterance).toBe('roll');
    const steps = pendingPlanSteps(chat(state, 'what should i do next?').session);
    expect(steps[0]).toBe('roll');
  });

  it('offers "roll" for a pirate ambush, never "land" or "scan"', () => {
    const state = buildCopilotState({
      gamePhase: 'MINIGAME',
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: 'kepler-186',
        remainingSeconds: 60,
        totalSeconds: 60,
        energyCost: 3,
      },
      minigames: {
        attempts: {},
        lastAssist: null,
        active: {
          kind: 'SIGNAL_JAMMER',
          key: 'copilot-test::SIGNAL_JAMMER::sol>kepler-186::1',
          attempt: 1,
          context: 'sol>kepler-186',
          subject: 'sol>kepler-186',
          traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: true },
        },
      },
    });
    expect(getNextHint(state, 'explicit')?.suggestedUtterance).toBe('roll');
    const step = chat(state, 'what should i do next?');
    expect(step.session.pending, 'a plan never rolls through pirates for you').toBeNull();
    const reply = step.session.messages[1].text;
    expect(reply).toContain('Try saying: "roll"');
    expect(reply).not.toContain('"land"');
    expect(reply).not.toContain('"scan"');
  });
});

describe('advice while a mining cycle is already running', () => {
  it('suggests waiting out the cycle instead of re-selecting the same element', () => {
    const state = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol-earth'],
      miningElement: 'Fe',
      discoveredElementIds: [],
    });
    const steps = pendingPlanSteps(chat(state, 'what should i do next').session);
    const phrase = steps[0];
    expect(phrase).toMatch(/^wait \d+ seconds?$/);
    expect(phrase).not.toMatch(/^mine/);
    const step = chat(state, phrase);
    expect(step.session.messages[1].text).not.toMatch(/not sure|can't do that/i);
  });
});

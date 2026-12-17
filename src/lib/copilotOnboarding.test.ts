/**
 * Onboarding questions for the Ship Co-Pilot: deterministic detection, StarBot's identity,
 * the win condition, live location and phase-aware "how do I…" guidance. These are
 * read-only, so the chat answers them immediately with no confirmation.
 */
import { describe, it, expect } from 'vitest';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import { isOnboardingCommand, planOnboardingCommand } from './copilotOnboardingPlanner';
import { planCopilotCommand } from './copilotPlanner';
import { parseCopilotCommand } from './shipCopilotParser';
import type { HowToTopic } from './copilotTypes';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function answer(input: string, state: GameState = buildCopilotState()): string {
  const step = submitCopilotInput(EMPTY_COPILOT_SESSION, input, state, NOW, () => 0);
  expect(step.session.pending, `"${input}" must not ask to confirm`).toBeNull();
  expect(step.actions, input).toEqual([]);
  return step.session.messages[1].text;
}

function howTo(topic: HowToTopic, state: GameState): string {
  return planOnboardingCommand({ kind: 'howto', topic }, state).reply.text;
}

describe('detectOnboardingCommand', () => {
  it.each([
    ['who are you', 'identity'],
    ['Hey, what are you?', 'identity'],
    ['are you an AI', 'identity'],
    ['Are you a language model?', 'identity'],
    ['is this an llm', null],
    ['what is your name', 'identity'],
    ['how do i win', 'win'],
    ['How to win?', 'win'],
    ['win condition', 'win'],
    ['what is the goal', 'win'],
    ['what’s the goal', 'win'],
    ['goal', 'win'],
    ['where am i', 'location'],
    ['what is my current location', 'location'],
    ['what system is this', 'location'],
  ])('%s → %s', (input, kind) => {
    const command = detectOnboardingCommand(input);
    expect(command?.kind ?? null).toBe(kind);
  });

  it.each([
    ['how do i scan', 'scan'],
    ['how do I mine?', 'mine'],
    ['how to warp', 'warp'],
    ['how do i trade', 'trade'],
    ['how do i plot a route', 'route'],
    ['how do i route to tesla', 'route'],
    ['what should i do to scan', 'scan'],
    ['what should i do about mining', 'mine'],
    ['can you tell me how do i scan', 'scan'],
  ])('%s guides the %s topic', (input, topic) => {
    expect(detectOnboardingCommand(input)).toEqual({ kind: 'howto', topic });
  });

  it('leaves ordinary commands and bare verbs alone', () => {
    for (const input of [
      'select tesla',
      'status',
      'tell me about tesla',
      'where',
      'goals',
      'scan',
    ]) {
      expect(detectOnboardingCommand(input), input).toBeNull();
    }
  });

  it.each([
    'what should i di next',
    'What should I di next?',
    'what should i di now',
    'whats next',
  ])('reads the typo\'d advice ask "%s" as the next move', (input) => {
    expect(detectOnboardingCommand(input)).toEqual({ kind: 'advice', ask: 'next' });
  });

  it("keeps the topic of a typo'd advice ask", () => {
    expect(detectOnboardingCommand('what should i di to mine')).toEqual({
      kind: 'howto',
      topic: 'mine',
    });
  });

  it("does not let a typo'd advice ask swallow a command earlier in the clause", () => {
    expect(detectOnboardingCommand('select tesla, what should i di next')).toBeNull();
  });

  it('only opens a question when it starts the clause, so a command later in the sentence wins', () => {
    expect(detectOnboardingCommand('select tesla, how do i warp')).toBeNull();
    expect(
      parseCopilotCommand('select tesla. how do i warp', buildCopilotState())?.command
    ).toEqual({
      kind: 'select',
      systemId: 'tesla',
    });
  });
});

describe('identity', () => {
  it('answers as StarBot, honestly and playfully, in every phase', () => {
    const phases: GamePhase[] = ['INSTALL_GATE', 'STAR_SYSTEM_HUB', 'IN_TRANSIT', 'END_GAME'];
    for (const gamePhase of phases) {
      const text = answer('who are you', buildCopilotState({ gamePhase }));
      expect(text).toContain('StarBot');
      expect(text).toContain('not a language model');
    }
  });

  it('the same answer for "are you an ai"', () => {
    expect(answer('are you an ai?')).toBe(answer('who are you'));
  });
});

describe('win condition', () => {
  it('reports progress toward all 118 elements from the Codex count', () => {
    const text = answer('how do i win', buildCopilotState({ discoveredElementIds: [1, 6, 8] }));
    expect(text).toContain('3 / 118 elements discovered');
    expect(text).toContain('115 to go');
    expect(text).toContain('Endless Mode');
  });

  it('starts at zero and reports zero progress', () => {
    expect(answer('win condition')).toContain('0 / 118 elements discovered');
  });

  it('says so once Endless Mode is active', () => {
    const text = answer(
      'goal',
      buildCopilotState({ endlessMode: true, discoveredElementIds: [1] })
    );
    expect(text).toContain('already in Endless Mode');
  });

  it('claims victory once the Codex is complete', () => {
    const everything = Array.from({ length: 118 }, (_, i) => i + 1);
    const text = answer('how to win', buildCopilotState({ discoveredElementIds: everything }));
    expect(text).toContain('Codex complete!');
    expect(text).toContain('118 / 118');
  });
});

describe('location', () => {
  it('names the live system and screen', () => {
    expect(answer('where am i')).toBe('You are in Sol on the Star System Hub screen.');
    expect(
      answer('what system is this', buildCopilotState({ currentLocationId: 'tesla' }))
    ).toContain('You are in Tesla');
  });

  it('describes the transit leg while in transit', () => {
    const hop = {
      fromNodeId: 'sol',
      toNodeId: 'kepler-186',
      remainingSeconds: 41.2,
      energyCost: 3,
    };
    const flying = buildCopilotState({ gamePhase: 'IN_TRANSIT', activeHop: hop });
    expect(answer('current location', flying)).toBe(
      'In transit from Sol to Kepler-186 (42s left).'
    );
  });
});

describe('how do I… guidance by topic and phase', () => {
  it('scan: orbital scan while orbiting, a system scan at the hub, a hint elsewhere', () => {
    const orbiting = buildCopilotState({ gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol-earth' });
    expect(howTo('scan', orbiting)).toContain('orbital scan');
    expect(howTo('scan', buildCopilotState())).toContain('scan this system');
    expect(howTo('scan', buildCopilotState({ gamePhase: 'IN_TRANSIT' }))).toContain(
      'Scanning happens in a star system'
    );
  });

  it("mine: lists the body's minable elements on the surface, and how to get there otherwise", () => {
    const landed = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });
    expect(howTo('mine', landed)).toBe(
      'Say "mine <element>", for example "mine Fe". Minable here: Fe, C.'
    );
    expect(howTo('mine', buildCopilotState())).toContain('Mining happens on the surface');
  });

  it('trade: market instructions at a spaceport, otherwise where to trade', () => {
    expect(howTo('trade', buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' }))).toContain(
      '"market"'
    );
    expect(howTo('trade', buildCopilotState())).toContain('at a spaceport');
  });

  it('route: plot and save from the hub; locked on other screens', () => {
    expect(howTo('route', buildCopilotState())).toContain('"select <system>"');
    const transit = buildCopilotState({ gamePhase: 'IN_TRANSIT' });
    expect(howTo('route', transit)).toContain('locked on the In Transit screen');
  });

  it('warp: picks up the plotted route, or asks for one first', () => {
    expect(howTo('warp', buildCopilotState())).toContain('No route yet');
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    expect(howTo('warp', routed)).toBe('Say "warp" to fly the first hop of your route (1 EN).');
    expect(howTo('warp', buildCopilotState({ gamePhase: 'LANDED_MINING' }))).toContain(
      'Warp starts from a star system or spaceport'
    );
  });
});

describe('what should I do: next step by screen', () => {
  const next = (state: GameState) => howTo('next', state);

  it('suggests a destination from revealed systems at the hub', () => {
    expect(next(buildCopilotState())).toContain('say "select Kepler-186"');
    expect(next(buildCopilotState())).toContain('charted: Kepler-186, Tesla');
  });

  it('points at the plotted route when one exists', () => {
    expect(next(buildCopilotState({ activeRoute: ['kepler-186'] }))).toContain('"warp"');
  });

  it('says so when nothing else is charted yet', () => {
    expect(next(buildCopilotState({ revealedNodeIds: ['sol'] }))).toContain('No other systems');
  });

  it('gives the next move on every other screen', () => {
    const cases: [Partial<GameState>, string][] = [
      [{ gamePhase: 'INSTALL_GATE' }, '"start"'],
      [{ gamePhase: 'SPACEPORT_WELCOME' }, '"market"'],
      [{ gamePhase: 'SPACEPORT_MARKET' }, '"buy 3 <element>"'],
      [{ gamePhase: 'SPACEPORT_JOB_BOARD' }, 'Jobs are listed'],
      [{ gamePhase: 'IN_TRANSIT' }, '"where am i"'],
      [{ gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol-earth' }, 'orbiting Earth'],
      [{ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' }, '"mine <element>"'],
      [{ gamePhase: 'MINIGAME' }, 'A minigame is on screen'],
      [{ gamePhase: 'PIRATE_LOSS' }, 'Pirates took their toll'],
      [{ gamePhase: 'END_GAME' }, 'Endless Mode'],
    ];
    for (const [overrides, expected] of cases) {
      const text = next(buildCopilotState(overrides));
      expect(text, JSON.stringify(overrides)).toContain(expected);
      expect(text).toContain('You are on the');
    }
  });

  it('is what "what should i do" answers in the chat', () => {
    expect(answer('what should i do')).toContain('say "select Kepler-186"');
  });
});

describe('onboarding plans', () => {
  it('are recognized as onboarding and carry no engine actions', () => {
    const command = { kind: 'identity' } as const;
    expect(isOnboardingCommand(command)).toBe(true);
    expect(isOnboardingCommand({ kind: 'status' })).toBe(false);
    const plan = planCopilotCommand(command, buildCopilotState());
    expect(plan.actions).toEqual([]);
    expect(plan.effect).toBeNull();
    expect(plan.blocked).toBeNull();
  });

  it('answer the same question the same way every time (deterministic)', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    expect(answer('how do i warp', state)).toBe(answer('how do i warp', state));
  });
});

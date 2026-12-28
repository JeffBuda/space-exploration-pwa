/**
 * "When …" as a question: StarBot answers the timing questions the game records, refuses the rest
 * in plain words, keeps every "when" that opens a condition refused, and never turns a timing
 * question into an order.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { probeFleetState } from '@/test/probeFleetFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotStep } from './copilotSession';
import { TIME_QUESTION_UNANSWERED } from './copilotTimeQuestion';
import { parseCopilotCommand } from './shipCopilotParser';

/** Aldrin-1 lost contact; Amundsen-1 is flying from Sol to Kepler-186. */
const FLEET = probeFleetState();

const IN_TRANSIT = buildCopilotState({
  gamePhase: 'IN_TRANSIT',
  activeHop: {
    fromNodeId: 'sol',
    toNodeId: 'kepler-186',
    remainingSeconds: 42,
    totalSeconds: 60,
    energyCost: 5,
  },
});

function ask(input: string, state: GameState = FLEET): CopilotStep {
  return submitCopilotInput(EMPTY_COPILOT_SESSION, input, state, 1, () => 0.5);
}

function replyOf(step: CopilotStep): string {
  return step.session.messages
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');
}

function expectNothingChanges(step: CopilotStep): void {
  expect(step.session.pending).toBeNull();
  expect(step.actions).toEqual([]);
  expect(step.effect).toBeNull();
}

describe('when a probe launched', () => {
  it.each([
    'When was Aldrin-1 launched?',
    'when did amundsen-1 launch',
    'when was aldrin one launched',
    'when was probe 1 launched',
    'Hey, when was aldrin-1 launched?',
    'Do you know when Aldrin-1 was launched?',
    'Can you tell me when aldrin-1 was launched?',
    'tell me when aldrin-1 was launched',
  ])('%s is answered with the launch facts', (input) => {
    const step = ask(input);
    expect(replyOf(step)).toContain('launched from Sol');
    expectNothingChanges(step);
  });

  it('says so when no probe has the name', () => {
    expect(replyOf(ask('When was Cook-4 launched?'))).toContain('No probe is called Cook-4');
  });
});

describe('when a probe arrives', () => {
  it.each([
    'When will Amundsen-1 arrive?',
    'when does probe 1 reach the next system',
    'I wonder when amundsen-1 will arrive',
    'when will this probe arrive',
  ])('%s is answered with the next stop and its countdown', (input) => {
    const step = ask(input);
    expect(replyOf(step)).toMatch(/reaches Kepler-186 in \d/);
    expectNothingChanges(step);
  });

  it('says where a probe that lost contact stopped', () => {
    expect(replyOf(ask('When will Aldrin-1 arrive?'))).toContain('lost contact');
  });
});

describe('when a probe lost contact', () => {
  it.each([
    'When did Aldrin-1 lose contact?',
    'when was aldrin-1 lost',
    'when did aldrin-1 go dark',
    'when did we lose contact with aldrin-1',
    'could you tell me when did aldrin-1 lose contact',
  ])('%s is answered with the game time of the loss', (input) => {
    const step = ask(input);
    expect(replyOf(step)).toMatch(/has lost contact \(.*T\+\d/);
    expectNothingChanges(step);
  });

  it('says a probe still flying has not lost contact', () => {
    expect(replyOf(ask('When did Amundsen-1 get lost?'))).toContain('in flight');
  });
});

describe('the other timing questions StarBot answers', () => {
  it.each([
    'When will we arrive?',
    'when does the warp end',
    'can you tell me when will we arrive',
    'Can you tell me when we arrive?',
    'Do you know when we get there?',
    'I wonder when we will arrive, thanks',
  ])('%s reports the time left on the hop', (input) => {
    const step = ask(input, IN_TRANSIT);
    expect(replyOf(step)).toContain('In transit from Sol to Kepler-186 (42s left)');
    expectNothingChanges(step);
  });

  it.each(['When is my contract due?', 'when do my contracts expire'])(
    '%s lists the active contracts with their time left',
    (input) => {
      expect(parseCopilotCommand(input, FLEET)?.command?.kind).toBe('contracts_active');
    }
  );

  it('answers when the player would go bankrupt with the runway', () => {
    const step = ask('When will I go bankrupt?');
    expect(replyOf(step)).toContain('Runway: about');
    expectNothingChanges(step);
  });

  it('answers a timing question and the question beside it in one line', () => {
    const reply = replyOf(ask('When was Aldrin-1 launched and show my energy.'));
    expect(reply).toContain('launched from Sol');
    expect(reply).toContain('Energy');
  });

  it('answers every question its own refusal offers', () => {
    const offered = [...TIME_QUESTION_UNANSWERED.matchAll(/“([^”]+)”/g)].map(([, text]) => text);
    expect(offered.length).toBeGreaterThanOrEqual(5);
    for (const question of offered) {
      const reply = replyOf(ask(question));
      expect(reply, question).not.toContain(TIME_QUESTION_UNANSWERED);
      expect(reply, question).not.toContain("can't answer that one yet");
    }
  });
});

describe('timing questions nothing answers', () => {
  it.each([
    'When can I afford 2 probes?',
    'When does mining finish?',
    'When can I mine iron?',
    'When was Tesla scanned?',
    'When did probe 2 find iron?',
    'When is contract 1 due?',
    'What happened after the pirates hit us?',
    'What do I do once I am in orbit?',
    'What happens when I scan?',
  ])('%s is refused in plain words, without answering a different question', (input) => {
    const step = ask(input);
    expect(replyOf(step)).toContain(TIME_QUESTION_UNANSWERED);
    expectNothingChanges(step);
  });
});

describe('a timing question is never an order', () => {
  it.each([
    'When is it safe, warp to Kepler-186',
    'When can I afford a probe, buy one',
    'When does mining finish, take off',
    'When do we land, mine iron',
    'When will we arrive, warp to Kepler-186',
    'When can I scan, then scan',
  ])('%s proposes and runs nothing', (input) => {
    expectNothingChanges(ask(input, buildCopilotState()));
  });
});

describe('a "when" that opens a condition stays refused, and the reply names it', () => {
  it.each([
    ['When I land, mine iron.', 'when'],
    ['When the scan finishes, warp.', 'when'],
    ['when ready, warp', 'when'],
    ['Take off when the mine is full.', 'when'],
    ['Tell me when Amundsen-1 arrives', 'when'],
    ['Can I scan when I land?', 'when'],
    ['Once we orbit, scan.', 'once'],
    ['After I scan, take off.', 'after'],
  ])('%s', (input, word) => {
    const step = ask(input);
    expect(replyOf(step)).toContain(`I can't act on '${word}'`);
    expectNothingChanges(step);
  });
});

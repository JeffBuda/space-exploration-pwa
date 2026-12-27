/**
 * "What should I do next?" in the chat: the phrases that ask for advice, the progressive hint
 * levels, and the rule that a suggested phrase is offered only when the normal parser and
 * planner accept it. A recording advisor stands in for the solver, so this file tests the chat
 * layer alone; the real advisor is tested in src/starbot/advisor.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { pendingPlanSteps } from '@/test/copilotPlanHelpers';
import { NO_ADVISOR } from './copilotAdviceStep';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import type { CopilotAdvisor, CopilotHint, CopilotSession, HintLevel } from './copilotTypes';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

interface RecordingAdvisor extends CopilotAdvisor {
  readonly levels: HintLevel[];
}

function advisorGiving(make: (level: HintLevel) => CopilotHint | null): RecordingAdvisor {
  const levels: HintLevel[] = [];
  return {
    levels,
    getNextHint: (_state, level) => {
      levels.push(level);
      return make(level);
    },
  };
}

function hintFor(topic: string, utterance?: string): (level: HintLevel) => CopilotHint {
  return (level) => ({
    topic,
    level,
    text: `${level} advice`,
    rationale: 'because it helps',
    suggestedUtterance: level === 'explicit' ? utterance : undefined,
  });
}

function ask(
  input: string,
  advisor: CopilotAdvisor,
  state: GameState = buildCopilotState(),
  session: CopilotSession = EMPTY_COPILOT_SESSION
) {
  const step = submitCopilotInput(session, input, state, NOW, () => 0, advisor);
  const reply = step.session.messages.at(-1)?.text ?? '';
  return { step, reply };
}

describe('advice phrases', () => {
  it.each([
    ['What should I do next?', 'next'],
    ['What should I do?', 'next'],
    ["What's the best next move?", 'next'],
    ['what is the best move', 'next'],
    ['just tell me what to do', 'next'],
    ['What can we do next?', 'next'],
    ["What's our next best course of action?", 'next'],
    ['what is the next best move', 'next'],
    ['What do you suggest?', 'next'],
    ['what would you recommend we do', 'next'],
    ['what would you do?', 'next'],
    ['Any suggestions?', 'next'],
    ['got any ideas', 'next'],
    ['What are our next moves?', 'next'],
    ['what else can we do', 'next'],
    ["What's the plan?", 'next'],
    ['Make me a plan', 'next'],
    ['give us a game plan', 'next'],
    ['plan my next few moves', 'next'],
    ["I'm stuck.", 'hint'],
    ['Give me a hint', 'hint'],
    ['can you give me a hint please', 'hint'],
    ['How can I make progress?', 'hint'],
    ['any hints?', 'hint'],
  ])('"%s" asks for %s advice', (input, ask) => {
    expect(detectOnboardingCommand(input)).toEqual({ kind: 'advice', ask });
  });

  it('keeps how-to questions that name an action as guidance', () => {
    expect(detectOnboardingCommand('what should i do to mine')).toEqual({
      kind: 'howto',
      topic: 'mine',
    });
    expect(detectOnboardingCommand('how do i start')).toEqual({ kind: 'howto', topic: 'next' });
  });

  it('does not take a command that merely contains the words', () => {
    expect(detectOnboardingCommand('select tesla, give me a hint')).toBeNull();
  });

  it('leaves route planning and topic questions to their own commands', () => {
    expect(detectOnboardingCommand('plan a new route')).toBeNull();
    expect(detectOnboardingCommand('plan a course')).toBeNull();
    expect(detectOnboardingCommand('any suggestions for contracts?')).not.toEqual({
      kind: 'advice',
      ask: 'next',
    });
  });
});

describe('advice replies', () => {
  it('offers a plan for "what should I do next?" built from the explicit advice, and runs nothing', () => {
    const advisor = advisorGiving(hintFor('travel:kepler-186', 'select Kepler-186'));
    const { step, reply } = ask('What should I do next?', advisor);
    expect(new Set(advisor.levels)).toEqual(new Set(['explicit']));
    expect(pendingPlanSteps(step.session)).toEqual(['select Kepler-186']);
    expect(reply).toContain('Proceed?');
    expect(step.actions).toEqual([]);
    expect(step.effect).toBeNull();
  });

  it('keeps the read-only hint when the first move is not something a plan runs', () => {
    const advisor = advisorGiving(hintFor('sell-cargo:Fe', 'market'));
    const state = buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' });
    const { step, reply } = ask('What should I do next?', advisor, state);
    expect(reply).toBe('explicit advice\nWhy: because it helps\nTry saying: "market"');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });

  it('a hint request stays a read-only hint, never a plan', () => {
    const advisor = advisorGiving(hintFor('travel:kepler-186', 'select Kepler-186'));
    const { step, reply } = ask("I'm stuck", advisor);
    expect(reply).toContain('gentle advice');
    expect(step.session.pending).toBeNull();
  });

  it('never offers a phrase the planner would refuse right now', () => {
    const advisor = advisorGiving(hintFor('travel:x', 'warp'));
    const { reply } = ask('what should i do next', advisor);
    expect(reply).toContain('explicit advice');
    expect(reply).not.toContain('Try saying');
  });

  it('never offers a phrase the parser cannot resolve to one command', () => {
    for (const phrase of ['select Narnia', 'is Kepler-186 close?', 'do a barrel roll']) {
      const { reply } = ask('what should i do next', advisorGiving(hintFor('t', phrase)));
      expect(reply, phrase).not.toContain('Try saying');
    }
  });

  it('starts a hint gentle and goes one level deeper each time it is repeated', () => {
    const advisor = advisorGiving(hintFor('travel:kepler-186', 'select Kepler-186'));
    const state = buildCopilotState();
    const first = ask('give me a hint', advisor, state);
    const second = ask('give me a hint', advisor, state, first.step.session);
    const third = ask('give me a hint', advisor, state, second.step.session);
    const fourth = ask('give me a hint', advisor, state, third.step.session);
    expect(first.reply).toContain('gentle advice');
    expect(first.reply).toContain('Ask again for a more specific hint.');
    expect(second.reply).toContain('specific advice');
    expect(third.reply).toContain('explicit advice');
    expect(third.reply).toContain('Try saying: "select Kepler-186"');
    expect(third.reply).not.toContain('Ask again');
    expect(fourth.reply).toContain('explicit advice');
  });

  it('starts over when the advice is about something else', () => {
    const state = buildCopilotState();
    const first = ask('give me a hint', advisorGiving(hintFor('a')), state);
    const again = ask('give me a hint', advisorGiving(hintFor('a')), state, first.step.session);
    expect(again.reply).toContain('specific advice');
    const other = ask('give me a hint', advisorGiving(hintFor('b')), state, again.step.session);
    expect(other.reply).toContain('gentle advice');
  });

  it('says so, and offers the screen guidance, when there is nothing to advise', () => {
    const { step, reply } = ask(
      "I'm stuck",
      advisorGiving(() => null)
    );
    expect(reply).toContain("I can't see a clear next step");
    expect(reply).toContain('You are on the');
    expect(reply).toContain('say help');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });

  it('falls back the same way when no advisor is wired in', () => {
    const { reply } = ask('what should i do next', NO_ADVISOR);
    expect(reply).toContain("I can't see a clear next step");
  });

  it('offers "wait" while in transit, where the parser accepts it', () => {
    const state = buildCopilotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: 'kepler-186',
        remainingSeconds: 90,
        totalSeconds: 90,
        energyCost: 3,
      },
    });
    const advisor = advisorGiving(hintFor('arriving:kepler-186', 'wait'));
    const { step, reply } = ask('what should I do next?', advisor, state);
    expect(pendingPlanSteps(step.session)[0]).toBe('wait');
    expect(reply).toContain('Proceed?');
  });

  it('offers "wait" at a low-energy hub, where it recharges', () => {
    const advisor = advisorGiving(hintFor('wait-for-energy', 'wait'));
    const { step, reply } = ask(
      'what should I do next?',
      advisor,
      buildCopilotState({ currentEnergy: 0 })
    );
    expect(pendingPlanSteps(step.session)[0]).toBe('wait');
    expect(reply).toContain('Proceed?');
  });

  it('is answered at once, with nothing to confirm, even while a proposal is pending', () => {
    const state = buildCopilotState({ activeRoute: ['kepler-186'] });
    const proposed = submitCopilotInput(EMPTY_COPILOT_SESSION, 'clear route', state, NOW, () => 0);
    expect(proposed.session.pending).not.toBeNull();
    const advisor = advisorGiving(hintFor('t'));
    const { step } = ask('what should i do next', advisor, state, proposed.session);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toEqual(proposed.session.pending);
  });
});

/**
 * Greetings and introductions in chat, including the time-aware layer: the initial greeting
 * of a new chat and the first bare greeting typed in a session carry the local time phrase;
 * later greetings stay plain, and a greeting mixed with a command never swallows the command.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { checkPersona } from '@/starbot/persona';
import { createInitialCopilotSession, greetingReply, matchGreeting } from './copilotGreeting';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';
import { getLocalTimeContext, type LocalTimeContext } from './localTime';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

/** An injected clock at a fixed local hour, in a fixed zone: deterministic in any runner. */
function localTimeAt(hour: number): LocalTimeContext {
  return getLocalTimeContext(new Date(2026, 0, 2, hour), 'Europe/London');
}

function send(
  session: CopilotSession,
  text: string,
  localTime: LocalTimeContext | null = localTimeAt(9),
  state: GameState = buildCopilotState()
) {
  return submitCopilotInput(session, text, state, NOW, () => 0, undefined, localTime);
}

const lastText = (session: CopilotSession) => session.messages.at(-1)?.text ?? '';

describe('matchGreeting', () => {
  it.each([
    'Hi',
    'hello',
    'Hey StarBot',
    'Good morning',
    'good evening!',
    'Hello there',
    'Greetings, starbot',
  ])('treats "%s" as a greeting', (input) => {
    expect(matchGreeting(input)).toBe('greeting');
  });

  it.each(['What can you do?', 'what do you do', 'What can you help with'])(
    'treats "%s" as a request for an introduction',
    (input) => {
      expect(matchGreeting(input)).toBe('introduction');
    }
  );

  it.each([
    "Hi, what's my cargo?",
    'hello, mine iron',
    'good morning, where am I',
    'Who are you?',
    'hi there friend',
  ])('leaves "%s" to the normal pipeline', (input) => {
    expect(matchGreeting(input)).toBeNull();
  });
});

describe('greetingReply', () => {
  it('greets with examples the player can run', () => {
    expect(greetingReply('greeting')).toContain('StarBot');
    expect(greetingReply('greeting')).toContain('"status"');
  });

  it('introduces StarBot and says when it asks before a change', () => {
    const text = greetingReply('introduction');
    expect(text).toContain('I ask "Proceed?" before bigger orders');
    expect(text).toContain('"scan"');
  });
});

describe('initial greeting of a new chat', () => {
  it("opens with the time-aware greeting, once, as StarBot's first message", () => {
    const session = createInitialCopilotSession(buildCopilotState(), NOW, localTimeAt(9));
    expect(session.messages).toHaveLength(1);
    expect(session.messages[0]).toMatchObject({ id: 0, role: 'copilot', confirmation: 'none' });
    expect(session.messages[0]?.text).toMatch(/^Good morning\. StarBot online\./);
    expect(checkPersona(session.messages[0]?.text ?? '')).toEqual([]);
    expect(session.pending).toBeNull();
  });

  it.each([
    [13, 'Good afternoon.'],
    [18, 'Good evening.'],
    [23, 'Good night.'],
  ])('hour %i opens with "%s"', (hour, phrase) => {
    const session = createInitialCopilotSession(buildCopilotState(), NOW, localTimeAt(hour));
    expect(session.messages[0]?.text?.startsWith(`${phrase} StarBot online.`)).toBe(true);
  });

  it('still greets, without a time phrase, when no clock context is supplied', () => {
    const session = createInitialCopilotSession(buildCopilotState(), NOW, null);
    expect(session.messages[0]?.text?.startsWith('StarBot online.')).toBe(true);
  });
});

describe('bare greetings typed in chat', () => {
  it.each(['hi', 'Hello!', 'hey StarBot', 'hello there', 'good morning', 'Good evening, StarBot'])(
    '"%s" is answered with the local greeting and an introduction',
    (input) => {
      const { session } = send(EMPTY_COPILOT_SESSION, input);
      expect(session.pending).toBeNull();
      expect(lastText(session)).toMatch(/^Good morning\. I'm StarBot/);
      expect(checkPersona(lastText(session))).toEqual([]);
    }
  );

  it.each([
    [13, 'Good afternoon.'],
    [18, 'Good evening.'],
    [23, 'Good night.'],
  ])('at hour %i a bare greeting answers "%s"', (hour, phrase) => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'hello', localTimeAt(hour));
    expect(lastText(session).startsWith(phrase)).toBe(true);
  });

  it('answers with the plain greeting when no clock context is injected', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'hi', null);
    expect(lastText(session)).toMatch(/^Hello\. I'm StarBot/);
  });

  it('never repeats the time phrase within one session', () => {
    const first = send(EMPTY_COPILOT_SESSION, 'hi', localTimeAt(9)).session;
    const second = send(first, 'hello', localTimeAt(18)).session;
    expect(lastText(second)).toMatch(/^Hello\. I'm StarBot/);
    expect(
      second.messages.filter((m) => /^Good (?:morning|afternoon|evening|night)\./.test(m.text))
    ).toHaveLength(1);
  });

  it('counts the initial greeting, so a typed greeting after it stays plain', () => {
    const opened = createInitialCopilotSession(buildCopilotState(), NOW, localTimeAt(9));
    const { session } = send(opened, 'hi', localTimeAt(9));
    expect(lastText(session)).toMatch(/^Hello\. I'm StarBot/);
  });

  it('does not swallow a command mixed with a greeting', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'hi, what is my cargo?');
    expect(lastText(session)).not.toMatch(/^Good (?:morning|afternoon|evening|night)\./);
    expect(lastText(session)).not.toMatch(/^Hello\. I'm StarBot/);
    expect(lastText(session)).toContain('Cargo');
  });

  it('keeps a pending proposal alive and reminds about it', () => {
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    const proposed = send(EMPTY_COPILOT_SESSION, 'clear route', localTimeAt(9), routed).session;
    expect(proposed.pending?.messageId).toBe(1);
    const { session } = send(proposed, 'hi', localTimeAt(9), routed);
    expect(session.pending?.messageId).toBe(1);
    expect(lastText(session)).toContain('Still waiting on: **Clear the route**');
  });
});

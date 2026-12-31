/**
 * Calling StarBot by name: the name is dropped before the line is read, however speech
 * recognition spelled it, and the transcript still shows the player's own words.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { readAddress, withTypedText } from './copilotAddress';
import { idle } from './copilotChatMessages';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function send(session: CopilotSession, text: string, state: GameState = buildCopilotState()) {
  return submitCopilotInput(session, text, state, NOW, () => 0);
}

const replyTo = (text: string) => send(EMPTY_COPILOT_SESSION, text).session.messages[1]?.text;

describe('readAddress', () => {
  it.each([
    ['Starbell, what should we do next?', 'what should we do next?'],
    ['Starbucks, what should we do next?', 'what should we do next?'],
    ['Star Bot, where am I?', 'where am I?'],
    ['StarBot: status', 'status'],
    ['starbot status', 'status'],
    ['Hey Starbucks what should we do next', 'what should we do next'],
    ['Okay, hey StarBot, scan', 'scan'],
    ['Star-bought, cargo', 'cargo'],
    ['Starboard — status', 'status'],
    ['Co-pilot, status', 'status'],
    ['Copilot status', 'status'],
    ['what should we do next, Starbucks?', 'what should we do next'],
    ['status, StarBot', 'status'],
    ['Hey, start about. What is our status?', 'What is our status?'],
    ['Hey start bot, status', 'status'],
    ["Hey, oh, no. Hey, start about. What's our status?", "Hey, oh, no. What's our status?"],
    ['Scan. Starbucks, status', 'Scan. status'],
  ])('reads "%s" as "%s"', (input, text) => {
    expect(readAddress(input)).toEqual({ text, addressed: true });
  });

  it.each(['start about', 'start bot', 'start', 'scan. start about', 'Start about the mission'])(
    'keeps "%s": without an opener, "start" is the order, not the name',
    (input) => {
      expect(readAddress(input)).toEqual({ text: input, addressed: false });
    }
  );

  it.each(['Starbot', 'Hey Starbucks!', 'Star bell?'])(
    'reads the name alone ("%s") as a hello',
    (input) => {
      expect(readAddress(input)).toEqual({ text: 'hello', addressed: true });
    }
  );

  it.each([
    'status',
    'start mining',
    'star map',
    'star system',
    'what is the star system',
    'rename my co-pilot',
    'hey, what is my cargo',
    'what should we do next',
  ])('leaves "%s" alone', (input) => {
    expect(readAddress(input)).toEqual({ text: input, addressed: false });
  });
});

describe('withTypedText', () => {
  it('leaves a step whose message at the index is not the player’s alone', () => {
    const step = idle(EMPTY_COPILOT_SESSION);
    expect(withTypedText(step, 0, 'typed')).toBe(step);
  });
});

describe('a line that calls StarBot by name', () => {
  it.each([
    'Starbell, what should we do next?',
    'Starbucks, what should we do next?',
    'Hey Star Bot, what should we do next',
    'Okay StarBot, what should we do next',
    'what should we do next, Starbucks?',
  ])('gets the answer to the line without the name: "%s"', (line) => {
    expect(replyTo(line)).toBe(replyTo('what should we do next?'));
    expect(replyTo(line)).not.toContain("I can't answer that one yet");
  });

  it('keeps the player’s own words in the transcript', () => {
    const [heard, reply] = send(EMPTY_COPILOT_SESSION, 'Starbucks, status').session.messages;
    expect(heard).toMatchObject({ role: 'user', text: 'Starbucks, status' });
    expect(reply?.text).toBe(replyTo('status'));
  });

  it('answers the name alone as a greeting', () => {
    const [heard, reply] = send(EMPTY_COPILOT_SESSION, 'Starbucks').session.messages;
    expect(heard?.text).toBe('Starbucks');
    expect(reply?.text).toContain("I'm StarBot");
  });

  it('still asks before acting: an order with the name in front waits for a yes', () => {
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    const asked = send(EMPTY_COPILOT_SESSION, 'Starbell, clear my route', routed);
    expect(asked.actions).toEqual([]);
    expect(asked.session.pending).toMatchObject({ command: { kind: 'clear_route' } });
    expect(asked.session.messages[0]?.text).toBe('Starbell, clear my route');
  });

  it('takes a yes with the name in front as the answer to the open proposal', () => {
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    const asked = send(EMPTY_COPILOT_SESSION, 'clear my route', routed);
    const answered = send(asked.session, 'Starbucks, yes', routed);
    expect(answered.session.pending).toBeNull();
    expect(answered.session.messages.at(-2)).toMatchObject({
      role: 'user',
      text: 'Starbucks, yes',
    });
  });
});

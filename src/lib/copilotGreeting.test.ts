import { describe, it, expect } from 'vitest';
import { greetingReply, matchGreeting } from './copilotGreeting';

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
    expect(text).toContain('I ask before any change, except a clear mining order');
    expect(text).toContain('"scan"');
  });
});

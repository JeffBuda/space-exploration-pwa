import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function send(session: CopilotSession, text: string, drawUnit = () => 0) {
  return submitCopilotInput(session, text, buildCopilotState(), NOW, drawUnit);
}

describe('chat-only flourishes', () => {
  it('answers a picture request with a sure line and an emoji, with no engine action', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'make me a picture of this');
    expect(step.session.messages.map((m) => m.role)).toEqual(['user', 'copilot']);
    expect(step.session.messages[1].text).toMatch(/^Sure! Here it is \p{Extended_Pictographic}$/u);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(step.effect).toBeNull();
  });

  it('answers "bad robot" with the poop emoji and no engine action', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'bad robot');
    expect(step.session.messages[1].text).toBe('💩');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });

  it('keeps a pending proposal waiting when a flourish arrives', () => {
    const proposed = send(EMPTY_COPILOT_SESSION, 'dock').session;
    expect(proposed.pending).not.toBeNull();
    const step = send(proposed, 'bad');
    expect(step.session.pending).toEqual(proposed.pending);
    expect(step.actions).toEqual([]);
  });

  it('picks the emoji from the injected draw', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'give me a picture', () => 0.99);
    expect(step.session.messages[1].text).toBe('Sure! Here it is 🎨');
  });

  it('draws once for each picture request, so repeated requests can differ', () => {
    const draws = [0, 0.99];
    const drawUnit = () => draws.shift() ?? 0;
    const first = send(EMPTY_COPILOT_SESSION, 'give me a picture', drawUnit).session;
    const second = send(first, 'give me a picture', drawUnit).session;
    expect(second.messages[1].text).toBe('Sure! Here it is 🌟');
    expect(second.messages[3].text).toBe('Sure! Here it is 🎨');
  });
});

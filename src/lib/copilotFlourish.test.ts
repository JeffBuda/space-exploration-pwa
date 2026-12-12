import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

/** A plotted route, so "clear route" is a change that still asks "Proceed?". */
const ROUTED = buildCopilotState({ activeRoute: ['kepler-186'] });

function send(session: CopilotSession, text: string, drawUnit = () => 0) {
  return submitCopilotInput(session, text, ROUTED, NOW, drawUnit);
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
    const proposed = send(EMPTY_COPILOT_SESSION, 'clear route').session;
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

  describe('echo', () => {
    it("repeats the player's words with no engine action", () => {
      const step = send(EMPTY_COPILOT_SESSION, 'repeat hello there');
      expect(step.session.messages.map((m) => m.role)).toEqual(['user', 'copilot']);
      expect(step.session.messages[1].text).toBe('hello there');
      expect(step.session.pending).toBeNull();
      expect(step.actions).toEqual([]);
      expect(step.effect).toBeNull();
    });

    it('recognizes echo, say, and say again triggers', () => {
      expect(send(EMPTY_COPILOT_SESSION, 'echo proceed to warp').session.messages[1].text).toBe(
        'proceed to warp'
      );
      expect(send(EMPTY_COPILOT_SESSION, 'say umm').session.messages[1].text).toBe('umm');
      expect(
        send(EMPTY_COPILOT_SESSION, 'say again the coordinates').session.messages[1].text
      ).toBe('the coordinates');
    });

    it('is checked before the command parser, so it wins over game verbs', () => {
      const step = send(EMPTY_COPILOT_SESSION, 'repeat mine iron');
      expect(step.session.messages[1].text).toBe('mine iron');
      expect(step.actions).toEqual([]);
      expect(step.session.pending).toBeNull();
    });

    it('keeps a pending proposal waiting when an echo arrives', () => {
      const proposed = send(EMPTY_COPILOT_SESSION, 'clear route').session;
      expect(proposed.pending).not.toBeNull();
      const step = send(proposed, 'echo wait');
      expect(step.session.pending).toEqual(proposed.pending);
      expect(step.actions).toEqual([]);
    });

    it('leaves bare repeat and say again to the normal parser', () => {
      const step = send(EMPTY_COPILOT_SESSION, 'repeat');
      expect(step.session.messages[1].text).toContain("Sorry, I didn't catch a command");
      expect(step.actions).toEqual([]);
    });
  });
});

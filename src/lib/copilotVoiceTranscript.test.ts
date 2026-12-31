/**
 * A real voice session, line by line: what Whisper wrote for a spoken "port", "StarBot" and
 * "status" must end in the order the player meant, never in a command nobody asked for. A guess
 * at a mishearing that changes the game is asked about first; a read of the ship is answered.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import {
  EMPTY_COPILOT_SESSION,
  appendCopilotReply,
  submitCopilotInput,
  type CopilotSession,
  type CopilotStep,
} from './copilotSession';

const NOW = Date.UTC(2026, 11, 30, 3, 8, 0);
const HUB: GameState = buildCopilotState();
const SUGGESTION =
  'Dock at the spaceport to sell your cargo.\nWhy: Selling cargo pays the bills.\nTry saying: "port"';

function send(session: CopilotSession, text: string, state: GameState = HUB): CopilotStep {
  return submitCopilotInput(session, text, state, NOW, () => 0);
}

const afterSuggestion = (): CopilotSession =>
  appendCopilotReply(EMPTY_COPILOT_SESSION, SUGGESTION, HUB, NOW);

const lastReply = (step: CopilotStep): string => step.session.messages.at(-1)?.text ?? '';
const repliesTo = (step: CopilotStep, from: number): string =>
  step.session.messages
    .slice(from)
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');

describe('the opening line: a call, a garbled clause and a status question', () => {
  const step = send(
    EMPTY_COPILOT_SESSION,
    "Hey, oh, get from the volume up. Hey, start about. What's our status?"
  );
  const reply = repliesTo(step, 0);

  it('reads "Hey, start about" as a call to StarBot, not as the order to start', () => {
    expect(reply).not.toMatch(/start/i);
    expect(reply).not.toContain('did not propose a change');
    expect(step.session.pending).toBeNull();
  });

  it('still says which clause it could not read, and still answers the status question', () => {
    expect(reply).toContain("I didn't catch “Hey, oh, get from the volume up” as a command.");
    expect(reply).toContain('Ship status:');
    expect(step.session.messages.some((message) => message.card?.title === 'Ship status')).toBe(
      true
    );
  });

  it('keeps the words the player said in the transcript', () => {
    expect(step.session.messages[0]?.text).toContain('Hey, start about.');
  });
});

describe('"port" spelled out, corrected or said twice', () => {
  it.each(['P-O-R-T.', 'p o r t', "So again, I'm the little P-O-R-T.", 'port PORT'])(
    'docks on "%s"',
    (heard) => {
      const step = send(EMPTY_COPILOT_SESSION, heard);
      expect(lastReply(step)).toBe('Docked at Sol.');
      expect(step.session.messages[0]?.text).toBe(heard);
    }
  );

  it('keeps "I said port PORT, not court" as the order port, not as an exclusion', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'I said port PORT, not court.');
    expect(lastReply(step)).toBe('Docked at Sol.');
    expect(repliesTo(step, 0)).not.toContain('leave out');
  });
});

describe('"court" heard for "port"', () => {
  it('asks before docking, and says what it heard', () => {
    const step = send(afterSuggestion(), 'Court.');
    const reply = lastReply(step);
    expect(reply).toContain('I heard “Court”.');
    expect(reply).toContain('Did you mean **Dock at the Sol spaceport**? Proceed?');
    expect(step.session.pending?.command).toEqual({ kind: 'port' });
    expect(step.actions).toEqual([]);
  });

  it('docks only once the player says yes', () => {
    const asked = send(send(EMPTY_COPILOT_SESSION, 'Court.').session, 'yes');
    expect(lastReply(asked)).toBe('Docked at Sol.');
    expect(asked.session.pending).toBeNull();
  });

  it('does nothing when the player says no', () => {
    const step = send(send(EMPTY_COPILOT_SESSION, 'Court.').session, 'no');
    expect(lastReply(step)).toBe('Cancelled.');
    expect(step.actions).toEqual([]);
  });

  it('keeps guessing towards the suggestion through failed attempts in between', () => {
    const failed = send(afterSuggestion(), 'banana hammock');
    expect(lastReply(failed)).toContain('You can say: port,');
    expect(send(failed.session, 'Court.').session.pending?.command).toEqual({ kind: 'port' });
  });

  it('asks nothing when there is no spaceport here to dock at', () => {
    const away = buildCopilotState({ currentLocationId: 'kepler-186' });
    const step = send(EMPTY_COPILOT_SESSION, 'Court.', away);
    expect(step.session.pending).toBeNull();
    expect(lastReply(step)).toContain("Sorry, I didn't catch a command.");
  });

  it('does not guess at a change when the player turned confirmations off', () => {
    const noConfirm: CopilotSession = { ...EMPTY_COPILOT_SESSION, confirmations: false };
    const step = send(noConfirm, 'Court.');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain("Sorry, I didn't catch a command.");
  });
});

describe('a mishearing of a read-only order', () => {
  it('answers at once, with a line that says what was heard', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'wear');
    expect(repliesTo(step, 0)).toBe(
      'I heard “wear”. Taking that as “where”.\nYou are in Sol on the Star System Hub screen.'
    );
    expect(step.session.pending).toBeNull();
  });
});

describe('a line that is not an order at all', () => {
  it('still gets the plain reply, with the suggested phrase first', () => {
    const step = send(afterSuggestion(), 'Peace.');
    expect(lastReply(step)).toMatch(/^Sorry, I didn't catch a command\.\nYou can say: port, /);
    expect(step.session.pending).toBeNull();
  });

  it('does not offer a phrase that would not run here', () => {
    const away = buildCopilotState({ currentLocationId: 'kepler-186' });
    const session = appendCopilotReply(EMPTY_COPILOT_SESSION, SUGGESTION, away, NOW);
    expect(lastReply(send(session, 'Peace.', away))).not.toContain('port');
  });
});

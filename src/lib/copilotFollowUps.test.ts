/**
 * Multi-turn conversations: follow-up turns that refer back to what the player or the
 * Co-Pilot said earlier. Each case replays the story's examples through the session.
 */
import { describe, it, expect } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import {
  EMPTY_COPILOT_SESSION,
  submitCopilotInput,
  type CopilotMessage,
  type CopilotSession,
} from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

/** A plotted route: "clear route" is a change that still asks "Proceed?" (select no longer does). */
const ROUTED = buildCopilotState({ activeRoute: ['kepler-186'] });

function send(session: CopilotSession, text: string, state: GameState = buildCopilotState()) {
  return submitCopilotInput(session, text, state, NOW, () => 0);
}

function converse(
  lines: readonly string[],
  state: GameState = buildCopilotState()
): CopilotSession {
  return lines.reduce((session, line) => send(session, line, state).session, EMPTY_COPILOT_SESSION);
}

function lastCopilot(session: CopilotSession): CopilotMessage {
  const copilot = session.messages.filter((message) => message.role === 'copilot');
  return copilot[copilot.length - 1];
}

/** A state with a second revealed system whose name starts with "Te", so "Te" is ambiguous. */
function stateWithTessera(): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      tessera: { ...base.universeNodes.tesla, id: 'tessera', name: 'Tessera' },
    },
    universeEdges: [
      ...base.universeEdges,
      {
        id: 'e-kepler-tessera',
        sourceId: 'kepler-186',
        targetId: 'tessera',
        distanceLY: 2,
        hasPirates: false,
      },
    ],
    revealedNodeIds: [...base.revealedNodeIds, 'tessera'],
  });
}

describe('taking the player to a place, then confirming', () => {
  it('"Take me to" plots the route at once, with nothing to confirm', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'Take me to Kepler-186.');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([{ type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'kepler-186' } }]);
  });

  it('"Yes." confirms the proposal made by "Clear my route"', () => {
    const session = converse(['Clear my route.'], ROUTED);
    expect(session.pending?.command).toEqual({ kind: 'clear_route' });
    const step = send(session, 'Yes.', ROUTED);
    expect(step.actions).toEqual([{ type: 'CLEAR_ROUTE' }]);
  });

  it('a later "Actually, save it instead" replaces the earlier proposal', () => {
    const session = converse(['Clear my route.', 'Actually, save my route instead.'], ROUTED);
    expect(session.pending?.command).toEqual({ kind: 'save_route' });
    expect(session.messages[1].confirmation).toBe('replaced');
  });
});

describe('read-only questions and their follow-ups', () => {
  it('answers "What is my energy?" at once, without asking to proceed', () => {
    const session = converse(['What is my energy?']);
    expect(session.pending).toBeNull();
    expect(lastCopilot(session).text).not.toContain('not a command');
    expect(lastCopilot(session).text).not.toContain('Proceed?');
  });

  it('answers "What about my cargo?" after an energy question', () => {
    const session = converse(['What is my energy?', 'What about my cargo?']);
    expect(session.pending).toBeNull();
    expect(lastCopilot(session).text).not.toContain('not a command');
    expect(session.messages.at(-2)?.role).toBe('user');
  });

  it('does not answer a question with a command that ignores the place it names', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'Where is Kepler-186?');
    expect(session.pending).toBeNull();
    expect(lastCopilot(session).text).not.toContain('not a command');
    expect(lastCopilot(session).text).toContain('where am I');
    expect(lastCopilot(session).text).toContain("can't answer that one yet");
    expect(lastCopilot(session).text).not.toContain('Sol');
  });

  it('still refuses to act on a question that would change the ship', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'Should I take me to Kepler-186?');
    expect(session.pending).toBeNull();
    expect(lastCopilot(session).text).not.toContain('not a command');
    expect(lastCopilot(session).text).toContain("That's possible now");
    expect(lastCopilot(session).text).not.toContain('Proceed?');
  });
});

describe('"it" and "there"', () => {
  it('"How far away is it?" resolves "it" to the place named a turn earlier', () => {
    const session = converse(['Tell me about Kepler-186.', 'How far away is it?']);
    expect(lastCopilot(session).card?.title).toBe('Kepler-186');
    expect(lastCopilot(session).text).toContain('I took “it” to mean Kepler-186.');
  });

  it('"there" resolves to the most recent place as well', () => {
    const session = converse(['Tell me about Kepler-186.', 'How far is there?']);
    expect(lastCopilot(session).card?.title).toBe('Kepler-186');
  });

  it('asks which place when the last turn named two', () => {
    const session = converse(['Tell me about Sol and Kepler-186.', 'How far away is it?']);
    expect(lastCopilot(session).text).toContain('Do you mean Sol or Kepler-186?');
    expect(lastCopilot(session).card).toBeUndefined();
  });

  it('asks what "it" means when nothing was named before', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'How far away is it?');
    expect(lastCopilot(session).text).toContain('What does “it” refer to?');
  });

  it('does not read "there" in "Is there a spaceport?" as a place', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'Is there a spaceport?');
    expect(lastCopilot(session).text).not.toContain('refer to');
    expect(lastCopilot(session).text).not.toContain('Which place');
  });

  it('gives up the old reference once the state has changed', () => {
    const session = converse(['Tell me about Kepler-186.']);
    const moved = send(
      session,
      'How far away is it?',
      buildCopilotState({ gamePhase: 'IN_TRANSIT' })
    );
    expect(lastCopilot(moved.session).text).toContain('What does “it” refer to?');
  });

  it('never resolves to a system the player has not revealed', () => {
    const revealedGhost = buildCopilotState({
      revealedNodeIds: ['sol', 'kepler-186', 'tesla', 'ghost'],
    });
    const session = converse(['Tell me about Ghost.'], revealedGhost);
    const hidden = send(session, 'How far away is it?', buildCopilotState());
    expect(lastCopilot(hidden.session).text).toContain('What does “it” refer to?');
    expect(lastCopilot(hidden.session).text).not.toContain('Ghost');
  });
});

describe('"that"', () => {
  it('"Do that." names the pending proposal but never confirms it', () => {
    const session = converse(['Clear my route.', 'Do that.'], ROUTED);
    expect(lastCopilot(session).text).toContain('To run **');
    expect(session.pending?.command).toEqual({ kind: 'clear_route' });
    expect(send(session, 'Do that.', ROUTED).actions).toEqual([]);
  });

  it('asks what "that" means when nothing is pending', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'Do that.');
    expect(lastCopilot(session).text).toContain('no pending proposal');
  });
});

describe('"again"', () => {
  it('repeats the last read-only answer', () => {
    const first = lastCopilot(converse(['What is my energy?']));
    const session = converse(['What is my energy?', 'Again.']);
    expect(session.messages.filter((m) => m.role === 'copilot')).toHaveLength(2);
    expect(lastCopilot(session).text).toContain(first.text);
  });

  it('never repeats a change on its own', () => {
    const session = converse(['Clear my route.', 'Again.'], ROUTED);
    expect(lastCopilot(session).text).toContain("won't repeat a change");
    expect(session.pending?.command).toEqual({ kind: 'clear_route' });
  });

  it('says there is nothing to repeat at the start of a session', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'again');
    expect(lastCopilot(session).text).toContain('nothing to repeat');
  });
});

describe('choosing from a list of matches', () => {
  it('"Take me to Te." lists the matches, and "The second one." picks one', () => {
    const state = stateWithTessera();
    const asked = converse(['Take me to Te.'], state);
    expect(asked.pending).toBeNull();
    expect(asked.context.lastCandidateList.map((option) => option.label)).toEqual([
      'Tesla',
      'Tessera',
    ]);
    const picked = send(asked, 'The second one.', state);
    expect(picked.actions.at(-1)).toEqual({
      type: 'PLOT_ROUTE_NODE',
      payload: { nodeId: 'tessera' },
    });
    expect(lastCopilot(picked.session).text).toContain('I took “the second one” to mean Tessera.');
  });

  it('"The other one." after picking one takes the other option', () => {
    const state = stateWithTessera();
    const session = converse(['Take me to Te.', 'The second one.'], state);
    const other = send(session, 'The other one.', state);
    expect(other.actions.at(-1)).toEqual({ type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'tesla' } });
  });

  it('"The second one." with no list asks which one is meant', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'The second one.');
    expect(lastCopilot(session).text).toContain("I don't have a list to pick from");
  });

  it('"The other one." with several options asks which one is meant', () => {
    const state = stateWithTessera();
    const session = converse(['Take me to Te.'], state);
    const other = send(session, 'The other one.', state);
    expect(lastCopilot(other.session).text).toContain('Which one?');
    expect(other.session.pending).toBeNull();
  });

  it('a list is only used by the very next turn', () => {
    const state = stateWithTessera();
    const session = converse(['Take me to Te.', 'Tell me about Kepler-186.'], state);
    const later = send(session, 'The second one.', state);
    expect(lastCopilot(later.session).text).toContain("I don't have a list to pick from");
  });
});

describe('pending proposals keep working around references', () => {
  it('"Yes." still confirms after a clarifying question', () => {
    const session = converse(['Clear my route.', 'Do that.', 'Yes.'], ROUTED);
    expect(session.messages.at(-1)?.role).toBe('copilot');
    expect(session.messages.some((m) => m.confirmation === 'confirmed')).toBe(true);
  });
});

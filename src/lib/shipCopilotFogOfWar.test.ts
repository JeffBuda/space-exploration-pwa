/**
 * Fog of war for the Ship Co-Pilot: unrevealed systems and their bodies can never be
 * matched, listed or proposed, while typos on revealed names auto-correct with a note.
 */
import { describe, it, expect } from 'vitest';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { parseCopilotCommand, type ParsedCopilotProposal } from './shipCopilotParser';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function parse(input: string, state: GameState = buildCopilotState()): ParsedCopilotProposal {
  const proposal = parseCopilotCommand(input, state);
  if (!proposal) throw new Error(`"${input}" was not recognized`);
  return proposal;
}

/** Hawking and its moon exist in the universe but have never been revealed. */
function withHiddenSystem(overrides: Partial<GameState> = {}): GameState {
  const base = buildCopilotState();
  const hiddenMoon: CelestialBody = {
    id: 'hawking-moon',
    systemId: 'hawking',
    parentBodyId: null,
    kind: 'moon',
    name: 'Hidden Moon',
    safety: 'Safe',
    resourceHints: ['Fe'],
    minableElements: ['Fe'],
  };
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      hawking: { ...base.universeNodes.ghost, id: 'hawking', name: 'Hawking' },
    },
    universeBodies: { ...base.universeBodies, hawking: [hiddenMoon] },
    ...overrides,
  });
}

describe('fog of war: unrevealed names never leak', () => {
  it('does not match an unrevealed system by name, prefix or typo', () => {
    const state = withHiddenSystem();
    for (const text of ['hawking', 'hawk', 'hawkng']) {
      const proposal = parse(`select ${text}`, state);
      expect(proposal.command, text).toBeNull();
      expect(proposal.rejection, text).toContain("isn't on my known charts");
      expect(proposal.rejection, text).not.toContain('Hawking');
    }
  });

  it('does not list unrevealed systems among the systems it knows', () => {
    const proposal = parse('select ghost', withHiddenSystem());
    expect(proposal.rejection).toBe(
      "“ghost” isn't on my known charts. I know: Sol, Kepler-186, Tesla."
    );
  });

  it('does not match a body of an unrevealed system, even by typo', () => {
    const state = withHiddenSystem({ currentLocationId: 'sol' });
    const proposal = parse('orbit hidden moon', state);
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain('known body');
    expect(proposal.rejection).not.toContain('Hidden Moon');
    expect(parse('orbit hiddn moon', state).command).toBeNull();
  });

  it('does not propose a body of an unrevealed system from a revealed system', () => {
    const state = withHiddenSystem({ currentLocationId: 'kepler-186' });
    const proposal = parse('orbit hidden moon', state);
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).not.toContain('Hidden Moon');
  });

  it('a unrevealed system with the same prefix does not make a revealed match ambiguous', () => {
    const state = withHiddenSystem({
      universeNodes: {
        ...withHiddenSystem().universeNodes,
        'kepler-452': {
          ...buildCopilotState().universeNodes.ghost,
          id: 'kepler-452',
          name: 'Kepler-452',
        },
      },
    });
    const proposal = parse('select kepler-186', state);
    expect(proposal.command).toEqual({ kind: 'select', systemId: 'kepler-186' });
    expect(proposal.note).toBeNull();
  });

  it('an unrevealed prefix match is refused rather than guessed', () => {
    const state = withHiddenSystem({
      universeNodes: {
        ...withHiddenSystem().universeNodes,
        'kepler-452': {
          ...buildCopilotState().universeNodes.ghost,
          id: 'kepler-452',
          name: 'Kepler-452',
        },
      },
    });
    const proposal = parse('select kepler-45', state);
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).not.toContain('Kepler-452');
  });

  it('the chat never proposes an unrevealed system', () => {
    const step = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'select hawking',
      withHiddenSystem(),
      NOW,
      () => 0
    );
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });
});

describe('typo auto-correction on revealed names', () => {
  it('corrects a typo on a revealed system and notes what it matched', () => {
    const proposal = parse('select keplr-186');
    expect(proposal.command).toEqual({ kind: 'select', systemId: 'kepler-186' });
    expect(proposal.note).toBe('I took “keplr-186” to mean Kepler-186.');
  });

  it('corrects a typo on a body of a revealed system', () => {
    const proposal = parse('orbit eath');
    expect(proposal.command).toEqual({ kind: 'orbit', bodyId: 'sol-earth' });
    expect(proposal.note).toBe('I took “eath” to mean Earth.');
  });

  it('corrects a typo on an element symbol or name', () => {
    expect(parse('mine ironn').note).toBe('I took “ironn” to mean Iron.');
  });

  it('adds no note for an exact or prefix match', () => {
    expect(parse('select kepler-186').note).toBeNull();
    expect(parse('select kep').note).toBeNull();
    expect(parse('orbit luna').note).toBeNull();
  });

  it('the chat shows the note and holds the typo-matched change for confirmation (US-CP-02)', () => {
    const step = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'select keplr-186',
      buildCopilotState(),
      NOW,
      () => 0
    );
    expect(step.actions).toEqual([]);
    expect(step.session.pending).not.toBeNull();
    expect(step.session.messages[1].text).toContain('I took “keplr-186” to mean Kepler-186.');
    expect(step.session.messages[1].text).toContain('Proceed?');
  });
});

describe('the new error paths name nothing unrevealed', () => {
  it('a too-short prefix offers only a revealed system', () => {
    const proposal = parse('select Ha', withHiddenSystem());
    expect(proposal.rejection).not.toContain('Hawking');
    expect(proposal.options.map((option) => option.id)).toEqual([]);
  });

  it('a choice between targets never names a hidden system the player did not type', () => {
    const proposal = parse('go to Tesla or Kepler-186', withHiddenSystem());
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).not.toContain('Hawking');
  });

  it('a refused file save names no hidden system', () => {
    const proposal = parse('save my game', withHiddenSystem());
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).not.toContain('Hawking');
  });
});

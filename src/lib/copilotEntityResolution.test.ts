/**
 * Entity resolution across the game's named things: systems, bodies and elements. Each type
 * is tested for exact, prefix, typo, spoken and possessive forms, for same-name and near-miss
 * collisions, and for hidden entities. Nothing unrevealed may be matched, listed or named.
 */
import { describe, it, expect } from 'vitest';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { reachableSystemIds } from './copilotTargetScope';
import { parseCopilotCommand, type ParsedCopilotProposal } from './shipCopilotParser';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function parse(input: string, state: GameState = buildCopilotState()): ParsedCopilotProposal {
  const proposal = parseCopilotCommand(input, state);
  if (!proposal) throw new Error(`"${input}" was not recognized`);
  return proposal;
}

function body(id: string, name: string, systemId: string): CelestialBody {
  return {
    id,
    systemId,
    parentBodyId: null,
    kind: 'planet',
    name,
    safety: 'Safe',
    resourceHints: ['Fe'],
    minableElements: ['Fe'],
    landingDuration: 20,
  };
}

/** The fixture with a second revealed system, Kepler-452, that shares Kepler-186's prefix. */
function withKeplerTwin(): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      'kepler-452': { ...base.universeNodes['kepler-186'], id: 'kepler-452', name: 'Kepler-452' },
    },
    revealedNodeIds: [...base.revealedNodeIds, 'kepler-452'],
  });
}

/** Revealed systems Tesla and Tesle differ by one letter: a typo of "Tesls" fits both. */
function withTeslaTwin(): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      tesle: { ...base.universeNodes.tesla, id: 'tesle', name: 'Tesle' },
    },
    revealedNodeIds: [...base.revealedNodeIds, 'tesle'],
  });
}

/** Ghost is never revealed. Hades is a body of Ghost, and Ghost is not in the ship's reach. */
function withHiddenBody(): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeBodies: { ...base.universeBodies, ghost: [body('ghost-hades', 'Hades', 'ghost')] },
  });
}

/** An element-named system, so a name can be a system and an element at once. */
function withIronSystem(): GameState {
  const base = buildCopilotState();
  return buildCopilotState({
    universeNodes: {
      ...base.universeNodes,
      'iron-sys': { ...base.universeNodes.tesla, id: 'iron-sys', name: 'Iron' },
    },
    revealedNodeIds: [...base.revealedNodeIds, 'iron-sys'],
  });
}

describe('system names', () => {
  it.each(['select Tesla', 'select TESLA', 'select tesla.', "select Tesla's"])(
    'matches the name exactly in any case or punctuation: %s',
    (input) => {
      expect(parse(input).command).toEqual({ kind: 'select', systemId: 'tesla' });
      expect(parse(input).note).toBeNull();
    }
  );

  it('matches the id and a spaced id', () => {
    expect(parse('select kepler-186').command).toEqual({ kind: 'select', systemId: 'kepler-186' });
    expect(parse('select kepler 186').command).toEqual({ kind: 'select', systemId: 'kepler-186' });
  });

  it('takes a unique prefix without a note', () => {
    const proposal = parse('select Kepl');
    expect(proposal.command).toEqual({ kind: 'select', systemId: 'kepler-186' });
    expect(proposal.note).toBeNull();
  });

  it.each(['select tesal', 'select tessla', 'select Teslaa'])(
    'corrects a transposed or doubled spoken name: %s',
    (input) => {
      const proposal = parse(input);
      expect(proposal.command).toEqual({ kind: 'select', systemId: 'tesla' });
    }
  );

  it('says what a corrected name was taken for', () => {
    expect(parse('select tesal').note).toBe('I took “tesal” to mean Tesla.');
  });

  it('asks rather than picks when a two-letter prefix is the only match', () => {
    const proposal = parse('select Te');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toBe('“te” is too short to be sure. Did you mean Tesla?');
    expect(proposal.options.map((option) => option.id)).toEqual(['tesla']);
  });

  it('asks which one when two systems share a prefix', () => {
    const proposal = parse('select Kepler', withKeplerTwin());
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toBe(
      '“kepler” matches several known systems: Kepler-186, Kepler-452. Which one?'
    );
    expect(proposal.options.map((option) => option.id)).toEqual(['kepler-186', 'kepler-452']);
  });

  it('keeps an exact id apart from its near-miss twin', () => {
    expect(parse('select Kepler-452', withKeplerTwin()).command).toEqual({
      kind: 'select',
      systemId: 'kepler-452',
    });
  });

  it('asks which one when a typo fits two near-identical systems equally', () => {
    const proposal = parse('select Tesls', withTeslaTwin());
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain('matches several known systems: Tesla, Tesle');
  });

  it('never matches a system to an element query', () => {
    const proposal = parse('mine iron', withIronSystem());
    expect(proposal.command).toEqual({ kind: 'mine', symbol: 'Fe' });
    expect(parse('select Fe', withIronSystem()).command).toBeNull();
  });
});

describe('body names', () => {
  it.each(['orbit Earth', 'orbit EARTH', 'orbit earth.', "orbit Earth's", 'orbit sol earth'])(
    'matches a body by name, id or any case or punctuation: %s',
    (input) => {
      expect(parse(input).command).toEqual({ kind: 'orbit', bodyId: 'sol-earth' });
    }
  );

  it('asks rather than picks when a two-letter body prefix is the only match', () => {
    const proposal = parse('orbit Ea');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toBe('“ea” is too short to be sure. Did you mean Earth?');
  });

  it('prefers the ship’s own system when another revealed system has a body of the same name', () => {
    const base = buildCopilotState();
    const state = buildCopilotState({
      universeBodies: { ...base.universeBodies, tesla: [body('tesla-earth', 'Earth', 'tesla')] },
    });
    expect(parse('orbit Earth', state).command).toEqual({ kind: 'orbit', bodyId: 'sol-earth' });
  });

  it('corrects a transposed body name with a note', () => {
    const proposal = parse('orbit Erath');
    expect(proposal.command).toEqual({ kind: 'orbit', bodyId: 'sol-earth' });
    expect(proposal.note).toBe('I took “erath” to mean Earth.');
  });

  it('finds a body of another revealed system after the ship’s own system', () => {
    const base = buildCopilotState();
    const state = buildCopilotState({
      universeBodies: { ...base.universeBodies, tesla: [body('tesla-prime', 'Prime', 'tesla')] },
    });
    expect(parse('orbit Prime', state).command).toEqual({ kind: 'orbit', bodyId: 'tesla-prime' });
  });

  it('never matches a body to a system query', () => {
    const proposal = parse('select Earth');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain("“earth” isn't on my known charts");
  });

  it('never matches a body of a hidden system, even by a typo, and never names it', () => {
    const proposal = parse('orbit Hadez', withHiddenBody());
    expect(proposal.command).toBeNull();
    expect(proposal.rejection?.toLowerCase()).not.toContain('hades');
  });
});

describe('element names', () => {
  it.each(['mine Fe', 'mine iron', 'mine IRON', 'mine Iron.', "mine Iron's"])(
    'matches a symbol or a name in any case: %s',
    (input) => {
      expect(parse(input).command).toEqual({ kind: 'mine', symbol: 'Fe' });
    }
  );

  it('takes a unique name prefix', () => {
    expect(parse('mine alumin').command).toEqual({ kind: 'mine', symbol: 'Al' });
  });

  it('corrects a transposed element name with a note', () => {
    const proposal = parse('mine iorn');
    expect(proposal.command).toEqual({ kind: 'mine', symbol: 'Fe' });
    expect(proposal.note).toBe('I took “iorn” to mean Iron.');
  });

  it('asks which element when a short name fits several', () => {
    const proposal = parse('mine Cal');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain('matches several elements');
  });
});

describe('hidden names', () => {
  it('a hidden system is not matched by a typo, and the reply does not name it', () => {
    const proposal = parse('select Gost');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection?.toLowerCase()).not.toContain('ghost');
  });

  it('the prefix of a hidden system is not offered', () => {
    const proposal = parse('select Gho');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection?.toLowerCase()).not.toContain('ghost');
    expect(proposal.options).toEqual([]);
  });

  it('a hidden system is never extracted as an entity', () => {
    const result = extractCopilotEntities('go to Gost', buildCopilotState());
    expect(result.entities).toEqual([]);
  });

  it('the reachable systems are the ship’s own system first, then the other revealed ones', () => {
    const state = buildCopilotState({ currentLocationId: 'tesla' });
    expect(reachableSystemIds(state)).toEqual(['tesla', 'sol', 'kepler-186']);
  });
});

describe('a choice between two targets is never acted on', () => {
  it.each([
    'Go to Kepler or Tesla.',
    'Buy iron or carbon.',
    'Orbit Earth or Luna',
    'Take me to Tesla or somewhere.',
  ])('asks which one, and proposes nothing: %s', (input) => {
    const proposal = parse(input, buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' }));
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toContain('Which one do you mean');
    const step = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      input,
      buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' }),
      NOW,
      () => 0
    );
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
  });

  it('names both targets as typed, and names no hidden one', () => {
    const proposal = parse('Go to Tesla or Ghost.');
    expect(proposal.rejection).toBe(
      'Which one do you mean: “tesla” or “ghost”? Name one at a time.'
    );
    expect(proposal.options).toEqual([]);
  });
});

describe('save and download only mean the chat log', () => {
  it('refuses an object other than the chat log', () => {
    const proposal = parse('Save my game to the cloud.');
    expect(proposal.command).toBeNull();
    expect(proposal.rejection).toBe(
      'I can only save the chat log as a file. Say "save" to download it.'
    );
  });

  it.each(['save the transcript', 'download the chat log', 'save to file'])(
    'still saves the chat log: %s',
    (input) => {
      expect(parse(input).command).toEqual({ kind: 'export_file' });
    }
  );
});

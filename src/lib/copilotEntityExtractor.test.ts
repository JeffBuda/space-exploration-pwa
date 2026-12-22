/**
 * Entity extraction: systems, bodies, elements, quantities, directions and probe
 * tiers, independent of verb position and scoped by fog-of-war.
 */
import { describe, it, expect } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { extractCopilotEntities, type EntityExtractionResult } from './copilotEntityExtractor';

interface Expected {
  readonly type: string;
  readonly value: string | number;
  readonly matchedBy: string;
  readonly canonicalId?: string;
}

function extract(text: string, state = buildCopilotState()): EntityExtractionResult {
  return extractCopilotEntities(text, state);
}

function summaries(result: EntityExtractionResult) {
  return result.entities.map((e) => ({
    type: e.type,
    value: e.value,
    matchedBy: e.matchedBy,
    canonicalId: e.canonicalId,
  }));
}

/** A resolved entity whose canonical id is its own value. */
function resolved(type: string, value: string, matchedBy: string): Expected {
  return { type, value, matchedBy, canonicalId: value };
}

function quantity(value: number): Expected {
  return { type: 'quantity', value, matchedBy: 'number', canonicalId: undefined };
}

const alphaNode = (id: string, name: string) => ({
  id,
  name,
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe' as const,
  bodyCount: 2,
  resourceHints: ['Fe', 'C'],
});

function ambiguousSystemsState() {
  return buildCopilotState({
    universeNodes: {
      sol: alphaNode('sol', 'Sol'),
      'kepler-186': alphaNode('kepler-186', 'Kepler-186'),
      tesla: alphaNode('tesla', 'Tesla'),
      'alpha-one': alphaNode('alpha-one', 'Alpha One'),
      'alpha-two': alphaNode('alpha-two', 'Alpha Two'),
    },
    revealedNodeIds: ['sol', 'kepler-186', 'tesla', 'alpha-one', 'alpha-two'],
  });
}

describe('system extraction', () => {
  it.each([
    { how: 'exact id', text: 'kepler-186', expected: [resolved('system', 'kepler-186', 'exact')] },
    { how: 'name', text: 'Sol', expected: [resolved('system', 'sol', 'exact')] },
    {
      how: 'unique prefix',
      text: 'kepler',
      expected: [resolved('system', 'kepler-186', 'prefix')],
    },
    { how: 'typo', text: 'keplr-186', expected: [resolved('system', 'kepler-186', 'fuzzy')] },
  ])('resolves a revealed system by $how', ({ text, expected }) => {
    expect(summaries(extract(text))).toEqual(expected);
  });

  it('resolves a system whether it sits before or after the action verb', () => {
    const kepler = [resolved('system', 'kepler-186', 'exact')];
    expect(summaries(extract('kepler-186 is where I want to go'))).toEqual(kepler);
    expect(summaries(extract('I want to go to kepler-186'))).toEqual(kepler);
  });

  it('reports two revealed systems sharing a prefix as ambiguous', () => {
    const result = extract('alpha', ambiguousSystemsState());
    expect(result.entities).toHaveLength(0);
    expect(result.ambiguities).toEqual([
      {
        type: 'system',
        rawText: 'alpha',
        candidateIds: ['alpha-one', 'alpha-two'],
      },
    ]);
  });
});

describe('body extraction', () => {
  it.each([
    { how: 'name', text: 'earth', expected: [resolved('body', 'sol-earth', 'exact')] },
    { how: 'id', text: 'luna', expected: [resolved('body', 'sol-luna', 'exact')] },
  ])('resolves a body of the current system by $how', ({ text, expected }) => {
    expect(summaries(extract(text))).toEqual(expected);
  });
});

describe('element extraction', () => {
  it.each([
    { how: 'name', text: 'iron', expected: [resolved('element', 'Fe', 'exact')] },
    { how: 'symbol', text: 'Fe', expected: [resolved('element', 'Fe', 'exact')] },
    { how: 'typo', text: 'carbn', expected: [resolved('element', 'C', 'fuzzy')] },
  ])('resolves an element by $how', ({ text, expected }) => {
    expect(summaries(extract(text))).toEqual(expected);
  });
});

describe('quantity extraction', () => {
  it.each([
    {
      how: 'beside an element',
      text: 'buy 5 iron',
      expected: [quantity(5), resolved('element', 'Fe', 'exact')],
    },
    {
      how: 'beside a probe tier',
      text: '5 recon',
      expected: [quantity(5), resolved('probe_tier', 'recon_mk1', 'alias')],
    },
  ])('extracts a quantity $how', ({ text, expected }) => {
    expect(summaries(extract(text))).toEqual(expected);
  });

  it('does not extract an unrelated number as a quantity', () => {
    expect(extract('system 5').entities).toHaveLength(0);
    expect(extract('warp').entities).toHaveLength(0);
  });

  it('extracts multiple entities in one utterance', () => {
    expect(summaries(extract('buy 3 iron at kepler-186'))).toEqual([
      quantity(3),
      resolved('element', 'Fe', 'exact'),
      resolved('system', 'kepler-186', 'exact'),
    ]);
  });
});

describe('direction and probe tier', () => {
  it.each([
    { how: 'NE', text: 'NE', expected: [resolved('direction', 'NE', 'alias')] },
    { how: 'north', text: 'north', expected: [resolved('direction', 'N', 'alias')] },
    {
      how: 'probe tier',
      text: 'recon',
      expected: [resolved('probe_tier', 'recon_mk1', 'alias')],
    },
    {
      how: 'probe tier mk2',
      text: 'recon mk2',
      expected: [resolved('probe_tier', 'recon_mk2', 'alias')],
    },
    {
      how: 'probe tier mk3',
      text: 'mk3',
      expected: [resolved('probe_tier', 'recon_mk3', 'alias')],
    },
  ])('resolves a direction or probe tier by alias: $how', ({ text, expected }) => {
    expect(summaries(extract(text))).toEqual(expected);
  });

  it('extracts tier and heading together', () => {
    expect(summaries(extract('probe recon NE'))).toEqual([
      resolved('probe_tier', 'recon_mk1', 'alias'),
      resolved('direction', 'NE', 'alias'),
    ]);
  });
});

describe('fog of war', () => {
  it('never resolves a hidden system', () => {
    const result = extract('ghost');
    expect(result.entities).toHaveLength(0);
    expect(result.unresolvedMentions).toHaveLength(0);
  });

  it('records a hidden proper-noun mention as unresolved without disclosing it', () => {
    const result = extract('Ghost');
    expect(result.entities).toHaveLength(0);
    expect(result.unresolvedMentions).toEqual([
      { type: 'system', rawText: 'Ghost', start: 0, end: 5 },
    ]);
  });
});

function withMars() {
  const base = buildCopilotState();
  return buildCopilotState({
    universeNodes: { ...base.universeNodes, mars: alphaNode('mars', 'Mars') },
    revealedNodeIds: [...base.revealedNodeIds, 'mars'],
  });
}

describe('verb position', () => {
  it('finds the same destination system wherever the verb sits', () => {
    const sentences = [
      'I want to visit Mars.',
      'Mars is where I want to go.',
      "I'd like to make Mars my next stop.",
      'Can we make Mars our next destination?',
      "Let's head over to Mars.",
    ];
    for (const sentence of sentences) {
      const systems = extract(sentence, withMars()).entities.filter((e) => e.type === 'system');
      expect(
        systems.map((e) => e.canonicalId),
        sentence
      ).toEqual(['mars']);
    }
  });

  it('does not read the "s" of a contraction as the direction South', () => {
    expect(summaries(extract("Let's"))).toEqual([]);
  });

  it.each([
    { how: 'a unit word between them', text: 'Mine five units of iron.' },
    { how: 'a number word beside an element', text: 'buy five iron' },
  ])('reads a quantity and an element with $how', ({ text }) => {
    expect(summaries(extract(text))).toEqual([quantity(5), resolved('element', 'Fe', 'exact')]);
  });

  it('extracts a count and a probe tier from a probe purchase', () => {
    expect(summaries(extract('Buy 12 recon probes.'))).toEqual([
      quantity(12),
      resolved('probe_tier', 'recon_mk1', 'alias'),
    ]);
  });

  it('extracts a probe tier and a heading from a launch request', () => {
    expect(summaries(extract('Launch a recon mk2 probe northeast.'))).toEqual([
      resolved('probe_tier', 'recon_mk2', 'alias'),
      resolved('direction', 'NE', 'alias'),
    ]);
  });

  it('does not treat an "all" quantity as a number', () => {
    expect(summaries(extract('Sell all my carbon.'))).toEqual([resolved('element', 'C', 'exact')]);
  });

  it('finds no entity in a descriptive body phrase it cannot resolve', () => {
    expect(extract('Orbit the red planet.').entities).toHaveLength(0);
  });
});

describe('ambiguity across categories', () => {
  it('reports a word that names an element and a body as ambiguous, not as either alone', () => {
    const base = buildCopilotState();
    const ironBody = { ...base.universeBodies.sol[0], id: 'sol-iron', name: 'Iron' };
    const state = buildCopilotState({ universeBodies: { sol: [ironBody] } });
    const result = extract('iron', state);
    expect(result.entities).toHaveLength(0);
    expect(result.ambiguities).toEqual([
      { type: 'body', rawText: 'iron', candidateIds: ['sol-iron'] },
      { type: 'element', rawText: 'iron', candidateIds: ['Fe'] },
    ]);
  });
});

describe('body scope', () => {
  it('resolves a body of another revealed system', () => {
    const base = buildCopilotState();
    const pluto = { ...base.universeBodies.sol[0], id: 'kepler-pluto', name: 'Pluto' };
    const state = buildCopilotState({
      universeBodies: {
        ...base.universeBodies,
        'kepler-186': [{ ...pluto, systemId: 'kepler-186' }],
      },
    });
    expect(summaries(extract('Pluto', state))).toEqual([resolved('body', 'kepler-pluto', 'exact')]);
  });

  it('never resolves a body of a hidden system', () => {
    const base = buildCopilotState();
    const vesta = { ...base.universeBodies.sol[0], id: 'ghost-vesta', name: 'Vesta' };
    const state = buildCopilotState({
      universeBodies: { ...base.universeBodies, ghost: [{ ...vesta, systemId: 'ghost' }] },
    });
    const result = extract('vesta', state);
    expect(result.entities).toHaveLength(0);
    expect(result.ambiguities).toHaveLength(0);
  });
});

describe('spoken-number body designators (US-CP-01)', () => {
  function hawkingState(extra: { readonly revealed?: boolean } = {}) {
    const base = buildCopilotState();
    const planet = { ...base.universeBodies.sol[0], id: 'hawking:p1', name: 'Hawking c' };
    const moon = { ...planet, id: 'hawking:p1:m0', name: 'Hawking c-1', kind: 'moon' as const };
    return buildCopilotState({
      universeNodes: {
        ...base.universeNodes,
        hawking: { ...base.universeNodes.tesla, id: 'hawking', name: 'Hawking' },
      },
      revealedNodeIds:
        extra.revealed === false ? base.revealedNodeIds : [...base.revealedNodeIds, 'hawking'],
      universeBodies: { ...base.universeBodies, hawking: [planet, moon] },
    });
  }

  it.each([
    'Hawking C – one',
    'scan hawking c one',
    'orbit hawking c 1',
    'orbit Hawking c-1',
    'orbit hawking c1',
    'orbit hawking c first',
  ])('reads "%s" as the single body Hawking c-1', (text) => {
    const result = extract(text, hawkingState());
    expect(summaries(result)).toEqual([resolved('body', 'hawking:p1:m0', 'exact')]);
    expect(result.ambiguities).toEqual([]);
    expect(result.unresolvedMentions).toEqual([]);
  });

  it('reads "<system> <letter>" as the planet body', () => {
    const result = extract('orbit hawking c', hawkingState());
    expect(summaries(result)).toEqual([resolved('body', 'hawking:p1', 'exact')]);
  });

  it('keeps a spoken quantity beside an element a quantity', () => {
    expect(summaries(extract('buy one iron', hawkingState()))).toEqual([
      quantity(1),
      resolved('element', 'Fe', 'exact'),
    ]);
  });

  it('reports a spoken designator naming two bodies as ambiguous, never guessing', () => {
    const base = hawkingState();
    const twin = {
      ...base.universeBodies.hawking[0],
      id: 'twin:p1',
      name: 'Hawking c',
      systemId: 'twin',
    };
    const twinMoon = { ...twin, id: 'twin:p1:m0', name: 'Hawking c-1', kind: 'moon' as const };
    const state = buildCopilotState({
      universeNodes: {
        ...base.universeNodes,
        twin: { ...base.universeNodes.tesla, id: 'twin', name: 'Twin' },
      },
      revealedNodeIds: [...base.revealedNodeIds, 'twin'],
      universeBodies: { ...base.universeBodies, twin: [twin, twinMoon] },
    });
    const result = extract('hawking c one', state);
    expect(result.entities).toEqual([]);
    expect(result.ambiguities).toEqual([
      {
        type: 'body',
        rawText: 'hawking c one',
        candidateIds: ['hawking:p1:m0', 'twin:p1:m0'],
      },
    ]);
  });

  it('never resolves a spoken designator in an unrevealed system', () => {
    const result = extract('Hawking c one', hawkingState({ revealed: false }));
    expect(result.entities).toEqual([]);
    expect(result.ambiguities).toEqual([]);
  });
});

describe('empty input', () => {
  it('returns empty results', () => {
    expect(extract('')).toEqual({
      entities: [],
      unresolvedMentions: [],
      ambiguities: [],
      choices: [],
    });
  });
});

describe('extracted entity shape', () => {
  it('carries source spans and normalized text', () => {
    const [entity] = extract('Iron').entities;
    expect(entity).toMatchObject({
      type: 'element',
      rawText: 'Iron',
      normalizedText: 'iron',
      value: 'Fe',
      canonicalId: 'Fe',
      start: 0,
      end: 4,
      matchedBy: 'exact',
    });
  });
});

describe('choices between two targets', () => {
  const choiceOf = (text: string) => extract(text).choices;

  it('reports two systems, or a system and a free word, joined by "or"', () => {
    expect(choiceOf('Go to Kepler-186 or Tesla')).toEqual([
      { first: 'Kepler-186', second: 'Tesla' },
    ]);
    expect(choiceOf('Take me to Tesla or somewhere')).toEqual([
      { first: 'Tesla', second: 'somewhere' },
    ]);
    expect(choiceOf('somewhere or Tesla')).toEqual([{ first: 'somewhere', second: 'Tesla' }]);
  });

  it('skips a number and an article between the target and "or"', () => {
    expect(choiceOf('buy 2 iron or the carbon')).toEqual([{ first: 'iron', second: 'carbon' }]);
  });

  it('reports nothing when "or" joins two commands, or has no target beside it', () => {
    expect(choiceOf('Land or take off')).toEqual([]);
    expect(choiceOf('Mine iron or sell carbon')).toEqual([]);
    expect(choiceOf('or Tesla')).toEqual([]);
    expect(choiceOf('Tesla or')).toEqual([]);
    expect(choiceOf('Tesla')).toEqual([]);
  });
});

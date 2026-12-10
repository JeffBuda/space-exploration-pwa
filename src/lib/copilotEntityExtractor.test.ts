/**
 * Entity extraction: systems, bodies, elements, quantities, directions and probe
 * tiers, independent of verb position and scoped by fog-of-war.
 */
import { describe, it, expect } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { extractCopilotEntities, type EntityExtractionResult } from './copilotEntityExtractor';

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
  it('resolves a revealed system by exact id', () => {
    expect(summaries(extract('kepler-186'))).toEqual([
      { type: 'system', value: 'kepler-186', matchedBy: 'exact', canonicalId: 'kepler-186' },
    ]);
  });

  it('resolves a revealed system by name', () => {
    expect(summaries(extract('Sol'))).toEqual([
      { type: 'system', value: 'sol', matchedBy: 'exact', canonicalId: 'sol' },
    ]);
  });

  it('resolves a revealed system by unique prefix', () => {
    expect(summaries(extract('kepler'))).toEqual([
      { type: 'system', value: 'kepler-186', matchedBy: 'prefix', canonicalId: 'kepler-186' },
    ]);
  });

  it('resolves a revealed system by typo', () => {
    expect(summaries(extract('keplr-186'))).toEqual([
      { type: 'system', value: 'kepler-186', matchedBy: 'fuzzy', canonicalId: 'kepler-186' },
    ]);
  });

  it('resolves a system whether it sits before or after the action verb', () => {
    const before = extract('kepler-186 is where I want to go');
    const after = extract('I want to go to kepler-186');
    expect(summaries(before)).toEqual([
      { type: 'system', value: 'kepler-186', matchedBy: 'exact', canonicalId: 'kepler-186' },
    ]);
    expect(summaries(after)).toEqual([
      { type: 'system', value: 'kepler-186', matchedBy: 'exact', canonicalId: 'kepler-186' },
    ]);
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
  it('resolves a body of the current system by name', () => {
    expect(summaries(extract('earth'))).toEqual([
      { type: 'body', value: 'sol-earth', matchedBy: 'exact', canonicalId: 'sol-earth' },
    ]);
  });

  it('resolves a body of the current system by id', () => {
    expect(summaries(extract('luna'))).toEqual([
      { type: 'body', value: 'sol-luna', matchedBy: 'exact', canonicalId: 'sol-luna' },
    ]);
  });
});

describe('element extraction', () => {
  it('resolves an element by name and by symbol', () => {
    expect(summaries(extract('iron'))).toEqual([
      { type: 'element', value: 'Fe', matchedBy: 'exact', canonicalId: 'Fe' },
    ]);
    expect(summaries(extract('Fe'))).toEqual([
      { type: 'element', value: 'Fe', matchedBy: 'exact', canonicalId: 'Fe' },
    ]);
  });

  it('resolves an element by typo', () => {
    expect(summaries(extract('carbn'))).toEqual([
      { type: 'element', value: 'C', matchedBy: 'fuzzy', canonicalId: 'C' },
    ]);
  });
});

describe('quantity extraction', () => {
  it('extracts a quantity beside an element', () => {
    expect(summaries(extract('buy 5 iron'))).toEqual([
      { type: 'quantity', value: 5, matchedBy: 'number', canonicalId: undefined },
      { type: 'element', value: 'Fe', matchedBy: 'exact', canonicalId: 'Fe' },
    ]);
  });

  it('extracts a quantity beside a probe tier', () => {
    expect(summaries(extract('5 recon'))).toEqual([
      { type: 'quantity', value: 5, matchedBy: 'number', canonicalId: undefined },
      { type: 'probe_tier', value: 'recon', matchedBy: 'alias', canonicalId: 'recon' },
    ]);
  });

  it('does not extract an unrelated number as a quantity', () => {
    expect(extract('system 5').entities).toHaveLength(0);
    expect(extract('warp').entities).toHaveLength(0);
  });

  it('extracts multiple entities in one utterance', () => {
    expect(summaries(extract('buy 3 iron at kepler-186'))).toEqual([
      { type: 'quantity', value: 3, matchedBy: 'number', canonicalId: undefined },
      { type: 'element', value: 'Fe', matchedBy: 'exact', canonicalId: 'Fe' },
      { type: 'system', value: 'kepler-186', matchedBy: 'exact', canonicalId: 'kepler-186' },
    ]);
  });
});

describe('direction and probe tier', () => {
  it('resolves a direction by alias', () => {
    expect(summaries(extract('NE'))).toEqual([
      { type: 'direction', value: 'NE', matchedBy: 'alias', canonicalId: 'NE' },
    ]);
    expect(summaries(extract('north'))).toEqual([
      { type: 'direction', value: 'N', matchedBy: 'alias', canonicalId: 'N' },
    ]);
  });

  it('resolves a probe tier by alias', () => {
    expect(summaries(extract('recon'))).toEqual([
      { type: 'probe_tier', value: 'recon', matchedBy: 'alias', canonicalId: 'recon' },
    ]);
  });

  it('extracts tier and heading together', () => {
    expect(summaries(extract('probe recon NE'))).toEqual([
      { type: 'probe_tier', value: 'recon', matchedBy: 'alias', canonicalId: 'recon' },
      { type: 'direction', value: 'NE', matchedBy: 'alias', canonicalId: 'NE' },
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

  it('extracts a quantity and an element from a sentence with a unit word between them', () => {
    expect(summaries(extract('Mine five units of iron.'))).toEqual([
      { type: 'quantity', value: 5, matchedBy: 'number', canonicalId: undefined },
      { type: 'element', value: 'Fe', matchedBy: 'exact', canonicalId: 'Fe' },
    ]);
  });

  it('reads a number word beside an element as a quantity', () => {
    expect(summaries(extract('buy five iron'))).toEqual([
      { type: 'quantity', value: 5, matchedBy: 'number', canonicalId: undefined },
      { type: 'element', value: 'Fe', matchedBy: 'exact', canonicalId: 'Fe' },
    ]);
  });

  it('extracts a count and a probe tier from a probe purchase', () => {
    expect(summaries(extract('Buy 12 recon probes.'))).toEqual([
      { type: 'quantity', value: 12, matchedBy: 'number', canonicalId: undefined },
      { type: 'probe_tier', value: 'recon', matchedBy: 'alias', canonicalId: 'recon' },
    ]);
  });

  it('extracts a probe tier and a heading from a launch request', () => {
    expect(summaries(extract('Launch a survey probe northeast.'))).toEqual([
      { type: 'probe_tier', value: 'survey', matchedBy: 'alias', canonicalId: 'survey' },
      { type: 'direction', value: 'NE', matchedBy: 'alias', canonicalId: 'NE' },
    ]);
  });

  it('does not treat an "all" quantity as a number', () => {
    expect(summaries(extract('Sell all my carbon.'))).toEqual([
      { type: 'element', value: 'C', matchedBy: 'exact', canonicalId: 'C' },
    ]);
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
    expect(summaries(extract('Pluto', state))).toEqual([
      { type: 'body', value: 'kepler-pluto', matchedBy: 'exact', canonicalId: 'kepler-pluto' },
    ]);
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

describe('empty input', () => {
  it('returns empty results', () => {
    expect(extract('')).toEqual({ entities: [], unresolvedMentions: [], ambiguities: [] });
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

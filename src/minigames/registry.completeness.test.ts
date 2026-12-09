import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { minigameDebugGames } from '@/game/minigameDebugGames';
import { MINIGAME_DEFS } from '@/minigames';
import { MINIGAME_UIS } from '@/minigames/ui.index';
import { findRegistryGaps, type RegistryParts } from '@/test/registryCompleteness';

const STORIES = 'src/stories/03-Minigames';
const BRIEFS = 'docs/minigames/briefs';

const storySources = readdirSync(STORIES)
  .filter((name) => name.endsWith('.stories.tsx'))
  .map((name) => readFileSync(join(STORIES, name), 'utf8'));

const briefIds = new Set(
  readdirSync(BRIEFS)
    .filter((name) => name.endsWith('.md') && !name.startsWith('_'))
    .map((name) => /^id:\s*(\S+)/m.exec(readFileSync(join(BRIEFS, name), 'utf8'))?.[1] ?? '')
);

const REAL: RegistryParts = {
  bindings: MINIGAME_DEFS,
  uis: MINIGAME_UIS,
  storySources,
  briefIds,
  debugGames: minigameDebugGames({}),
};

const kinds = Object.keys(MINIGAME_DEFS);

describe('registry completeness (G-07, G-16)', () => {
  it.each(kinds)('%s comes with everything a game needs', (kind) => {
    const gaps = findRegistryGaps(REAL).filter((gap) => gap.startsWith(`${kind}:`));
    expect(gaps).toEqual([]);
  });
});

describe('a missing piece fails by name', () => {
  const kind = 'SIGNAL_JAMMER';
  const gapsWith = (patch: Partial<RegistryParts>) =>
    findRegistryGaps({ ...REAL, ...patch }).filter((gap) => gap.startsWith(`${kind}:`));

  it('names a missing UI entry', () => {
    expect(gapsWith({ uis: { ...MINIGAME_UIS, [kind]: undefined } })).toEqual([
      'SIGNAL_JAMMER: no MINIGAME_UIS entry',
    ]);
  });

  it('names a UI entry without a dock', () => {
    const broken = { Container: MINIGAME_UIS[kind]?.Container } as never;
    expect(gapsWith({ uis: { ...MINIGAME_UIS, [kind]: broken } })).toEqual([
      'SIGNAL_JAMMER: its MINIGAME_UIS entry has no Container and Dock',
    ]);
  });

  it('names a missing Playable story', () => {
    const without = storySources.map((source) => source.replace(`sandboxStories('${kind}'`, ''));
    expect(gapsWith({ storySources: without })).toEqual([
      'SIGNAL_JAMMER: no Playable story (sandboxStories) in src/stories/03-Minigames',
    ]);
  });

  it('names a missing brief', () => {
    expect(gapsWith({ briefIds: new Set() })).toEqual([
      'SIGNAL_JAMMER: no brief in docs/minigames/briefs',
    ]);
  });

  it('names a missing Debug tab section', () => {
    const debugGames = REAL.debugGames.filter((game) => game.kind !== kind);
    expect(gapsWith({ debugGames })).toEqual([
      'SIGNAL_JAMMER: no Debug tab section, so no export button',
    ]);
  });

  it('names a game whose key is wrong, whose params are invalid or whose traits are incomplete', () => {
    const binding = MINIGAME_DEFS[kind];
    const bad = {
      ...binding,
      kind: 'OTHER',
      assistThreshold: 0,
      traits: { ...binding.traits, onBody: undefined },
      params: [{ ...binding.params[0], default: 999 }],
    } as never;
    expect(gapsWith({ bindings: { ...MINIGAME_DEFS, [kind]: bad } })).toEqual([
      'SIGNAL_JAMMER: the list keys it as OTHER',
      'SIGNAL_JAMMER: its phase traits are incomplete',
      'SIGNAL_JAMMER: its assist threshold is not a d100 target',
      'SIGNAL_JAMMER: param tolerancePercent is not valid',
    ]);
  });
});

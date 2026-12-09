import { describe, expect, it } from 'vitest';
import { lintBrief } from './guards/briefLint.mjs';
import {
  addDecisionRow,
  addKind,
  addToList,
  addToUiList,
  namesFor,
  renderGame,
} from './newMinigame.mjs';

const names = namesFor('BEACON_TAP', 'Beacon Tap');

describe('namesFor', () => {
  it('derives every spelling from the id', () => {
    expect(names).toEqual({
      ID: 'BEACON_TAP',
      SLUG: 'beacon-tap',
      P: 'BeaconTap',
      c: 'beaconTap',
      TITLE: 'Beacon Tap',
    });
  });

  it('makes a title from the id when none is given', () => {
    expect(namesFor('SOLAR_FLARE_DODGE').TITLE).toBe('Solar Flare Dodge');
  });

  it.each(['lowercase_id', 'ONEWORD', 'HAS-DASH_X', 'TRAILING_'])('rejects %s', (id) => {
    expect(() => namesFor(id)).toThrow(/not an id/);
  });
});

describe('renderGame', () => {
  const files = renderGame(names);

  it('makes the slice, the story and the brief', () => {
    expect(Object.keys(files).sort()).toEqual([
      'docs/minigames/briefs/BEACON_TAP.md',
      'src/minigames/beacon-tap/config.ts',
      'src/minigames/beacon-tap/constants.ts',
      'src/minigames/beacon-tap/def.ts',
      'src/minigames/beacon-tap/params.ts',
      'src/minigames/beacon-tap/sim.test.ts',
      'src/minigames/beacon-tap/sim.ts',
      'src/minigames/beacon-tap/types.ts',
      'src/minigames/beacon-tap/ui/BeaconTapHostView.tsx',
      'src/minigames/beacon-tap/ui/beaconTapUi.test.tsx',
      'src/minigames/beacon-tap/ui/beaconTapUi.ts',
      'src/minigames/beacon-tap/ui/useBeaconTapControls.ts',
      'src/stories/03-Minigames/BeaconTap.stories.tsx',
    ]);
  });

  it('leaves no placeholder behind', () => {
    for (const [path, text] of Object.entries(files)) {
      expect(text, path).not.toMatch(/__(ID|SLUG|P|c|TITLE)__/);
    }
  });

  it('names the game by its id where the registry looks for it', () => {
    expect(files['src/minigames/beacon-tap/def.ts']).toContain(
      "kind: '__ID__'".replace('__ID__', 'BEACON_TAP')
    );
    expect(files['src/stories/03-Minigames/BeaconTap.stories.tsx']).toContain(
      "sandboxStories('BEACON_TAP')"
    );
  });

  it('writes a brief the brief lint accepts', () => {
    expect(lintBrief('BEACON_TAP.md', files['docs/minigames/briefs/BEACON_TAP.md'])).toEqual([]);
  });
});

const LIST = `import type { MinigameBinding } from '@/engine/minigames/bind';
import { A_BINDING } from '@/minigames/a/def';

export const MINIGAME_DEFS: Readonly<Record<MinigameKind, MinigameBinding>> = {
  A: A_BINDING,
};
`;

describe('registration edits', () => {
  it('adds the kind to the union', () => {
    expect(addKind("export type MinigameKind = 'A' | 'B';", 'C_D')).toBe(
      "export type MinigameKind = 'A' | 'B' | 'C_D';"
    );
  });

  it('adds an import and an entry to the game list', () => {
    const next = addToList(LIST, names);
    expect(next).toContain("import { BEACON_TAP_BINDING } from '@/minigames/beacon-tap/def';");
    expect(next).toContain('  A: A_BINDING,\n  BEACON_TAP: BEACON_TAP_BINDING,\n};');
  });

  it('adds an import and an entry to the UI list', () => {
    const source = `import { A_UI } from '@/minigames/a/ui';
export { describeLostLanding } from '@/x';

export const MINIGAME_UIS: Readonly<Partial<Record<MinigameKind, MinigameUi>>> = {
  A: A_UI,
};
`;
    const next = addToUiList(source, names);
    expect(next).toContain(
      "import { BEACON_TAP_UI } from '@/minigames/beacon-tap/ui/beaconTapUi';"
    );
    expect(next).toContain('  A: A_UI,\n  BEACON_TAP: BEACON_TAP_UI,\n};');
  });

  it('stops when the list has changed shape', () => {
    expect(() => addToList('nothing here', names)).toThrow(/cannot find/);
  });

  it('adds the next decision row', () => {
    const log = '| D-001 | 2026-01-01 | a | b |\n| D-047 | 2026-12-08 | c | d |\n';
    const next = addDecisionRow(log, names, '2027-01-02');
    expect(next.split('\n').filter(Boolean).at(-1)).toMatch(
      /^\| D-048 \| 2027-01-02 \| .*Beacon Tap/
    );
    expect(addDecisionRow('| D-009 | x | y | z |', names, '2027-01-02')).toContain('| D-010 |');
  });
});

import { describe, expect, it } from 'vitest';
import { ledgerFor, namesFor, renderGame } from './newMinigame.mjs';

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

  it('makes the slice and the story', () => {
    expect(Object.keys(files).sort()).toEqual([
      'src/minigames/beacon-tap/config.ts',
      'src/minigames/beacon-tap/constants.ts',
      'src/minigames/beacon-tap/def.ts',
      'src/minigames/beacon-tap/golden.ts',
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
    expect(files['src/minigames/beacon-tap/def.ts']).toContain("kind: 'BEACON_TAP'");
    expect(files['src/stories/03-Minigames/BeaconTap.stories.tsx']).toContain(
      "sandboxStories('BEACON_TAP')"
    );
  });

  it('starts the game with its own golden hash, not a shared one', () => {
    expect(files['src/minigames/beacon-tap/golden.ts']).toContain(
      "export const BEACON_TAP_GOLDEN_HASH = '00000000';"
    );
  });
});

describe('ledgerFor', () => {
  it('opens the ledger with a row numbered by the game prefix', () => {
    expect(ledgerFor(names, '2027-01-02')).toContain(
      '| MG-BEACON-TAP-001 | 2027-01-02 | Beacon Tap (BEACON_TAP) joined the list'
    );
  });
});

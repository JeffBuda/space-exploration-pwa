import { describe, expect, it } from 'vitest';
import { decisionRowFor, namesFor, renderGame } from './newMinigame.mjs';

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
});

describe('decisionRowFor', () => {
  it('names the game and the ID it was given', () => {
    expect(decisionRowFor(names, 'D-058', '2027-01-02')).toMatch(
      /^\| D-058 \| 2027-01-02 \| The minigame golden hash was re-recorded because Beacon Tap \(BEACON_TAP\) joined/
    );
  });
});

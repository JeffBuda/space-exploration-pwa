import { describe, expect, it } from 'vitest';
import { minigameLogOf, presentationOf } from './minigamePresentation';

describe('presentationOf', () => {
  it('gives the HUD title of each shipped game', () => {
    expect(presentationOf('SIGNAL_JAMMER')?.title).toBe('Pirate Ambush');
    expect(presentationOf('MINING_PROBE_LANDER')?.title).toBe('Mining Probe Lander');
  });

  it('knows nothing of an unknown kind, even an inherited name', () => {
    expect(presentationOf('NO_SUCH_GAME')).toBeUndefined();
    expect(presentationOf('constructor')).toBeUndefined();
    expect(presentationOf('')).toBeUndefined();
  });
});

describe('minigameLogOf', () => {
  it('gives the Log lines of each shipped game, and none for an unknown kind', () => {
    expect(minigameLogOf('SIGNAL_JAMMER')?.won).toBe('Jammed the pirate signal');
    expect(minigameLogOf('MINING_PROBE_LANDER')?.won).toBe('Landed the probe on {body}');
    expect(minigameLogOf('NO_SUCH_GAME')).toBeUndefined();
  });
});

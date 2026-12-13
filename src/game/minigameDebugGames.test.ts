import { describe, expect, it } from 'vitest';
import { MINIGAME_DEFS } from '@/minigames';
import { minigameDebugGames } from './minigameDebugGames';

describe('minigameDebugGames', () => {
  it('lists every game, with titles from the defs', () => {
    const games = minigameDebugGames({});
    expect(games.map((game) => game.kind).sort()).toEqual(Object.keys(MINIGAME_DEFS).sort());
    expect(games.find((game) => game.kind === 'MINING_PROBE_LANDER')?.title).toBe(
      'Mining Probe Lander'
    );
  });

  it('starts every parameter at its default and untuned', () => {
    for (const game of minigameDebugGames({})) {
      expect(game.tuned).toBe(false);
      for (const param of game.params) expect(param.value).toBe(param.default);
    }
  });

  it('shows an override as the value and marks only that game tuned', () => {
    const games = minigameDebugGames({ MINING_PROBE_LANDER: { gravityPercent: 150 } });
    const lander = games.find((game) => game.kind === 'MINING_PROBE_LANDER');
    expect(lander?.tuned).toBe(true);
    expect(lander?.params.find((param) => param.id === 'gravityPercent')?.value).toBe(150);
    expect(games.find((game) => game.kind === 'SIGNAL_JAMMER')?.tuned).toBe(false);
  });

  it('lists the Flip-a-Quark threshold stepper for every game, tunable like any param', () => {
    for (const game of minigameDebugGames({})) {
      const spec = game.params.find((param) => param.id === 'assistThresholdPercent');
      expect(spec, game.kind).toEqual(
        expect.objectContaining({
          min: 1,
          max: 100,
          default: MINIGAME_DEFS[game.kind].assistThreshold,
          value: MINIGAME_DEFS[game.kind].assistThreshold,
        })
      );
    }
    const tuned = minigameDebugGames({ SIGNAL_JAMMER: { assistThresholdPercent: 80 } });
    const jammer = tuned.find((game) => game.kind === 'SIGNAL_JAMMER');
    expect(jammer?.tuned).toBe(true);
    expect(jammer?.params.find((param) => param.id === 'assistThresholdPercent')?.value).toBe(80);
  });

  it('ignores an empty override record', () => {
    expect(minigameDebugGames({ SIGNAL_JAMMER: {} }).every((game) => !game.tuned)).toBe(true);
  });
});

import { test, expect } from '@playwright/test';
import { MINIGAME_DEFS } from '../../src/game/minigameFixtures';
import type { GameState } from '../../src/lib/universe';
import { acknowledgeHeldResult } from './helpers/acknowledgeResult';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed, holdMinigameClock, hopN1toN2 } from './helpers/phaseScenarios';
import { UAT_SEED } from './helpers/universe';

/**
 * One journey for every game in the registry, so a new game is covered with no spec edit: a
 * practice run opens on Instructions, where Flip a Quark settles the run and puts the ship
 * back where it started, with nothing spent.
 */
const kinds = Object.keys(MINIGAME_DEFS);

function practiceRun(kind: string): GameState {
  const binding = Object.values(MINIGAME_DEFS).find((candidate) => candidate.kind === kind);
  if (!binding) throw new Error(`no game ${kind}`);
  return {
    ...hubSeed,
    gamePhase: 'MINIGAME',
    activeHop: hopN1toN2,
    minigames: {
      attempts: {},
      lastAssist: null,
      active: {
        kind: binding.kind,
        key: `${UAT_SEED}::${kind}::registry::1`,
        attempt: 1,
        traits: binding.traits,
        practice: { origin: 'STAR_SYSTEM_HUB' },
      },
    },
  };
}

test.describe('Every registered minigame plays through the shared MINIGAME screen', () => {
  for (const kind of kinds) {
    test(`${kind}: a practice run shows Flip a Quark, and returns the ship`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await holdMinigameClock(page, 'MINIGAME');
      await seedGameRun(page, { state: practiceRun(kind), lastTimestampMs: Date.now() });

      const flip = page.getByRole('button', { name: /Flip a Quark/ });
      await expect(flip).toBeVisible();
      await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
      await flip.click();
      // The roll parks its verdict as a held result; OK returns the ship.
      await acknowledgeHeldResult(page);
      await expect(flip).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Open Star Chart' })).toBeVisible();
      await expect(page.getByText(/Probe lost\./)).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
});

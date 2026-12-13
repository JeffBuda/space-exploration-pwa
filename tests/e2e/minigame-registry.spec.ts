import { test, expect } from '@playwright/test';
import { MINIGAME_DEFS } from '../../src/game/minigameFixtures';
import type { GameState } from '../../src/lib/universe';
import { acknowledgeHeldResult } from './helpers/acknowledgeResult';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed, holdMinigameClock, hopN1toN2 } from './helpers/phaseScenarios';
import { UAT_SEED } from './helpers/universe';

/**
 * One journey for every game in the registry, so a new game is covered with no spec edit: a
 * migrated game's practice run opens on Instructions, where Flip a Quark settles the run and
 * puts the ship back where it started, with nothing spent; an un-migrated game (the temporary
 * T5 adapter) plays chromeless with no dock at all.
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
  const MIGRATED = new Set(['CORE_IGNITION', 'MINING_PROBE_LANDER', 'PASSWORD_HAXR']);
  for (const kind of kinds) {
    test(`${kind}: a practice run shows Flip a Quark or plays chromeless, and returns the ship`, async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await holdMinigameClock(page, 'MINIGAME');
      await seedGameRun(page, { state: practiceRun(kind), lastTimestampMs: Date.now() });

      if (MIGRATED.has(kind)) {
        const flip = page.getByRole('button', { name: /Flip a Quark/ });
        await expect(flip).toBeVisible();
        await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
        await flip.click();
        // The roll parks its verdict as a held result; OK returns the ship.
        await acknowledgeHeldResult(page);
        await expect(flip).toHaveCount(0);
      } else {
        // Clock held: the run stays in chromeless play (its flip journey returns with T5).
        await expect(page.getByTestId('app-shell')).toHaveAttribute('data-screen-chrome', 'none');
        await expect(
          page.getByRole('button', { name: /Flip a Quark|Roll d100 instead/ })
        ).toHaveCount(0);
        expect(errors).toEqual([]);
        return;
      }
      await expect(page.getByRole('button', { name: 'Open Star Chart' })).toBeVisible();
      await expect(page.getByText(/Probe lost\./)).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
});

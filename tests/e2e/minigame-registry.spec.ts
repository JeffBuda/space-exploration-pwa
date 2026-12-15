import { test, expect, type Page } from '@playwright/test';
import { MINIGAME_DEFS } from '../../src/game/minigameFixtures';
import type { GameState } from '../../src/lib/universe';
import { acknowledgeHeldResult, resultsShowing } from './helpers/acknowledgeResult';
import { seedGameRun } from './helpers/seedIndexedDb';
import { hubSeed, hopN1toN2 } from './helpers/phaseScenarios';
import { UAT_SEED } from './helpers/universe';

/**
 * The three-stage standard over the registry (T8), geometry/ARIA only:
 * - every game: a practice run opens on Instructions with chrome, Flip a Quark parks the roll
 *   on Results (roll vs threshold, chrome back), and Continue returns the ship with nothing spent;
 * - one representative per archetype: the game's start verb drops the chrome (phone and desktop
 *   deck), shows the countdown, and the idle run ends losing into Results, whose Continue
 *   resumes the engine flow.
 */
const kinds = Object.keys(MINIGAME_DEFS);

/** Each game's own start verb from its instructions descriptor (Scanr reads `Scan`). */
const START_LABELS: Readonly<Record<string, string>> = {
  CARGO_SNAG: 'Snag cargo',
  CORE_IGNITION: 'Start Ignition',
  MINING_PROBE_LANDER: 'Start Landing',
  ORBITAL_PLANET_SCANR: 'Scan',
  PASSWORD_HAXR: 'Start Breach',
  SIGNAL_JAMMER: 'Start Jamming',
  SOLDIERING_CIRCUIT: 'Start Routing',
};

function startLabelFor(kind: string): string {
  const label = START_LABELS[kind];
  if (!label) throw new Error(`no start label for ${kind}`);
  return label;
}

function practiceRun(kind: string, durationSeconds?: number): GameState {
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
        ...(durationSeconds !== undefined ? { params: { durationSeconds } } : {}),
      },
    },
  };
}

/** The shortest countdown the Debug tab allows the game, so the idle run ends inside the spec. */
function shortestDurationSeconds(kind: string): number {
  const binding = Object.values(MINIGAME_DEFS).find((candidate) => candidate.kind === kind);
  const spec = binding?.params.find((candidate) => candidate.id === 'durationSeconds');
  if (!binding || !spec) throw new Error(`no durationSeconds param for ${kind}`);
  return spec.min;
}

async function expectChromePresent(page: Page): Promise<void> {
  await expect(page.getByTestId('top-hud-bar')).toBeVisible();
  // The phone layout carries the bottom drawer; the desktop deck stands in for it.
  if ((page.viewportSize()?.width ?? 0) < 1280) {
    await expect(page.getByTestId('bottom-drawer')).toHaveCount(1);
  }
}

async function expectChromeless(page: Page, startLabel: string): Promise<void> {
  await expect(page.getByTestId('top-hud-bar')).toHaveCount(0);
  await expect(page.getByTestId('bottom-drawer')).toHaveCount(0);
  await expect(page.getByTestId('desktop-deck')).toHaveCount(0);
  await expect(page.getByRole('button', { name: startLabel, exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Flip a Quark/ })).toHaveCount(0);
}

/** Instructions (chrome) → start verb (chromeless, countdown) → idle loss → Results → Continue home. */
async function playJourney(page: Page, kind: string): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await seedGameRun(page, {
    state: practiceRun(kind, shortestDurationSeconds(kind)),
    lastTimestampMs: Date.now(),
  });

  const wide = (page.viewportSize()?.width ?? 0) >= 1280;
  await expect(page.getByTestId('minigame-instructions')).toBeVisible();
  await expectChromePresent(page);
  if (wide) await expect(page.getByTestId('desktop-deck')).toBeVisible();
  const startLabel = startLabelFor(kind);
  await page.getByRole('button', { name: startLabel, exact: true }).click();

  await expectChromeless(page, startLabel);
  await expect(page.getByText(/^\d+(?:\.\d+)?\s*s(?:\s+left)?$/).first()).toBeVisible();

  await expect.poll(() => resultsShowing(page), { timeout: 30_000 }).toBe(true);
  const results = page.getByTestId('minigame-results');
  await expect(results).not.toContainText('You lost');
  await expect(results).toContainText('Outcome:');
  await expectChromePresent(page);
  if (wide) await expect(page.getByTestId('desktop-deck')).toBeVisible();

  await acknowledgeHeldResult(page);
  await expect(page.getByRole('button', { name: /Flip a Quark/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open Star Chart' })).toBeVisible();
  expect(errors).toEqual([]);
}

test.describe('Every registered minigame plays through the shared MINIGAME screen', () => {
  for (const kind of kinds) {
    test(`${kind}: a practice run shows Flip a Quark, and returns the ship`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await seedGameRun(page, { state: practiceRun(kind), lastTimestampMs: Date.now() });

      const flip = page.getByRole('button', { name: /Flip a Quark/ });
      await expect(page.getByTestId('minigame-instructions')).toBeVisible();
      await expectChromePresent(page);
      await expect(flip).toBeVisible();
      await expect(
        page.getByRole('button', { name: startLabelFor(kind), exact: true })
      ).toBeVisible();
      await flip.click();
      // The roll parks its verdict as a held result; Results shows roll vs threshold under
      // normal chrome, and Continue returns the ship.
      await expect.poll(() => resultsShowing(page)).toBe(true);
      await expect(page.getByTestId('minigame-results')).toContainText(
        /Quark flip: rolled \d+, needed \d+\+/
      );
      await expectChromePresent(page);
      await acknowledgeHeldResult(page);
      await expect(flip).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Open Star Chart' })).toBeVisible();
      await expect(page.getByText(/Probe lost\./)).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
});

/** One Play journey per archetype present in the registry (MODIFIER has no game yet). */
const PLAY_REPRESENTATIVES = [
  { archetype: 'INTERRUPT', kind: 'SIGNAL_JAMMER' },
  { archetype: 'GATE', kind: 'ORBITAL_PLANET_SCANR' },
  { archetype: 'ACTIVITY', kind: 'SOLDIERING_CIRCUIT' },
] as const;

test.describe('One Play journey per archetype: chromeless play, countdown, held Results', () => {
  for (const { archetype, kind } of PLAY_REPRESENTATIVES) {
    test(`${archetype} (${kind}): Play drops the chrome and the countdown ends the run`, async ({
      page,
    }) => {
      await playJourney(page, kind);
    });
  }
});

test.describe('the desktop deck follows the same stages', () => {
  test.use({
    viewport: { width: 1280, height: 800 },
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
  });

  test('SIGNAL_JAMMER: the deck is present on Instructions/Results and absent while Playing', async ({
    page,
  }) => {
    await playJourney(page, 'SIGNAL_JAMMER');
  });
});

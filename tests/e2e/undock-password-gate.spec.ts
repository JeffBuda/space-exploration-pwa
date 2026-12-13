/**
 * Undock password gate journey, in a real browser at the phone reference viewport.
 *
 * Real locator clicks throughout (no synthetic dispatch): the questions here are
 * "can the player reach Undock / the d100 roll / Start Breach, and where does the
 * ship end up?" — hit-testing and layout are the point, so jsdom would prove little.
 * The seeded fixtures pick attempts by outcome (gate triggered or not, assist won or
 * lost) using the engine's own rolls, the same pattern as `landingAssistWins`.
 */
import { test, expect } from '@playwright/test';
import { acknowledgeHeldResult } from './helpers/acknowledgeResult';
import { seedGameRun } from './helpers/seedIndexedDb';
import { PHASE_SCENARIOS } from './helpers/phaseScenarios';
import { expectCleanLayout, expectVisibleWithoutScrolling } from './helpers/layoutAudit';
import { MINIGAME_DEFS, isUndockGateTriggered } from '../../src/game/minigameFixtures';
import type { GameState } from '../../src/lib/universe';

const welcome = PHASE_SCENARIOS.find((s) => s.name === 'SPACEPORT_WELCOME');
const COUNTER = 'PASSWORD_HAXR::sol';

/** A docked Sol state whose next undock attempt has the wanted gate (and assist) outcome. */
function dockedWithOutcome(want: { triggered: boolean; assist?: boolean }): GameState {
  if (!welcome) throw new Error('missing SPACEPORT_WELCOME scenario');
  for (let used = 0; used < 500; used += 1) {
    const state: GameState = {
      ...welcome.state,
      minigames: {
        attempts: used > 0 ? { [COUNTER]: used } : {},
        active: null,
        lastAssist: null,
      },
    };
    if (isUndockGateTriggered(state, used + 1) !== want.triggered) continue;
    if (want.assist === undefined) return state;
    const key = `${state.originalSeed}::PASSWORD_HAXR::sol::${String(used + 1)}`;
    if (MINIGAME_DEFS.PASSWORD_HAXR.assistRoll(key).succeeded === want.assist) return state;
  }
  throw new Error(`no undock attempt in 500 for ${JSON.stringify(want)}`);
}

async function seedDocked(page: Parameters<typeof seedGameRun>[0], state: GameState) {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
  await expect(page.getByRole('button', { name: /Undock to System Orbit/ })).toBeVisible();
}

/** The document itself must not scroll or overflow sideways on the phone layout (BT-2). */
async function expectNoDocumentOverflow(page: Parameters<typeof seedGameRun>[0]) {
  const overflow = await page.evaluate(() => ({
    horizontal: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    vertical: document.documentElement.scrollHeight - document.documentElement.clientHeight,
  }));
  expect(overflow.horizontal, 'document horizontal overflow').toBeLessThanOrEqual(1);
  expect(overflow.vertical, 'document vertical overflow').toBeLessThanOrEqual(1);
}

test('a gated undock opens the password briefing with its reason front and centre', async ({
  page,
}) => {
  await seedDocked(page, dockedWithOutcome({ triggered: true }));
  await page.getByRole('button', { name: /Undock to System Orbit/ }).click();

  const reason = page.locator('[data-ux-critical]', { hasText: 'power-up password' });
  await expect(reason).toBeVisible();
  const box = await reason.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(0);
  expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);

  await expectVisibleWithoutScrolling(
    page.getByRole('button', { name: 'Start Breach' }),
    'undock password briefing'
  );
  await expectNoDocumentOverflow(page);

  // The briefing is an intentional overlay over the held keypad, so the full layout
  // audit applies to the playing screen it reveals — start the breach and audit that.
  await page.getByRole('button', { name: 'Start Breach' }).click();
  await expect(page.getByRole('button', { name: 'Guess A' })).toBeEnabled();
  await expectCleanLayout(page, 'undock password playing screen');
});

test('the briefing stays usable at a constrained short height', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 667 });
  await seedGameRun(page, {
    state: dockedWithOutcome({ triggered: true }),
    lastTimestampMs: Date.now(),
  });
  await page.getByRole('button', { name: /Undock to System Orbit/ }).click();
  await expect(page.locator('[data-ux-critical]', { hasText: 'power-up password' })).toBeVisible();
  await expectVisibleWithoutScrolling(
    page.getByRole('button', { name: /Roll d100 instead/ }),
    'short-height d100 roll'
  );
  // No full layout audit here: with the briefing held, its overlay intentionally
  // covers the disabled keypad (see the briefing test above for the playing audit).
});

test('a winning d100 assist completes the undock to the system hub', async ({ page }) => {
  await seedDocked(page, dockedWithOutcome({ triggered: true, assist: true }));
  await page.getByRole('button', { name: /Undock to System Orbit/ }).click();
  await page.getByRole('button', { name: /Roll d100 instead/ }).click();
  await acknowledgeHeldResult(page);
  await expect(page.getByRole('button', { name: 'Open Star Chart' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Undock to System Orbit/ })).toHaveCount(0);
});

test('a losing d100 assist blocks the undock and puts the ship back in the spaceport', async ({
  page,
}) => {
  await seedDocked(page, dockedWithOutcome({ triggered: true, assist: false }));
  await page.getByRole('button', { name: /Undock to System Orbit/ }).click();
  await page.getByRole('button', { name: /Roll d100 instead/ }).click();
  await acknowledgeHeldResult(page);
  await expect(page.getByRole('button', { name: /Undock to System Orbit/ })).toBeVisible();
  await expect(page.getByTestId('spaceport-hub-tiles')).toBeVisible();
});

test('an ungated undock goes straight to the system hub, no briefing', async ({ page }) => {
  await seedDocked(page, dockedWithOutcome({ triggered: false }));
  await page.getByRole('button', { name: /Undock to System Orbit/ }).click();
  await expect(page.getByRole('button', { name: 'Open Star Chart' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start Breach' })).toHaveCount(0);
});

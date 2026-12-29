import { test, expect, type Page } from '@playwright/test';
import { MINIGAME_DEFS } from '../../src/game/minigameFixtures';
import type { GameState } from '../../src/lib/universe';

type PendingMinigameResult = NonNullable<GameState['minigames']['pendingResult']>;
import { expectFullscreenStage } from './helpers/fullscreenStage';
import { seedGameRun } from './helpers/seedIndexedDb';
import { holdMinigameClock, hubSeed, hopN1toN2 } from './helpers/phaseScenarios';
import { UAT_SEED } from './helpers/universe';

/**
 * Every minigame is a fullscreen, chromeless experience in all three stages — Instructions,
 * Playing and Results — at every screen size: no Top HUD, no bottom drawer or desktop deck, the
 * shell exactly the viewport, nothing cut off or scrolling, every control reachable, and the
 * content centered. A game whose layout overflows or sits off-center fails here, by name.
 * Frame time is frozen so Playing is measured at its first frame, not mid-run.
 */
const kinds = Object.keys(MINIGAME_DEFS);

/** Results' only button stays at least this far above the screen's bottom edge. */
const BOTTOM_EDGE_MARGIN_PX = 40;

const START_LABELS: Readonly<Record<string, string>> = {
  CAPITAL_ENCOUNTER: 'Play',
  CARGO_SNAG: 'Snag cargo',
  CORE_IGNITION: 'Start Ignition',
  MINING_PROBE_LANDER: 'Start Landing',
  ORBITAL_PLANET_SCANR: 'Scan',
  PASSWORD_HAXR: 'Start Breach',
  SIGNAL_JAMMER: 'Start Jamming',
  SOLDIERING_CIRCUIT: 'Start Routing',
};

const SCREENS = [
  { name: 'iPhone SE', width: 375, height: 667, phone: true },
  { name: 'iPhone 15', width: 393, height: 852, phone: true },
  { name: 'iPad portrait', width: 820, height: 1180, phone: false },
  { name: 'desktop', width: 1280, height: 800, phone: false },
] as const;

function bindingFor(kind: string) {
  const binding = Object.values(MINIGAME_DEFS).find((candidate) => candidate.kind === kind);
  if (!binding) throw new Error(`no game ${kind}`);
  return binding;
}

function startLabelFor(kind: string): string {
  const label = START_LABELS[kind];
  if (!label) throw new Error(`no start label for ${kind}`);
  return label;
}

/** A held win, built the way the engine builds it: the oracle's verdict and final state. */
function heldWin(kind: string): PendingMinigameResult {
  const binding = bindingFor(kind);
  const key = runKey(kind);
  const log = binding.solve(key);
  const verdict = binding.judge(key, log);
  return {
    result: { kind: binding.kind, context: '', won: verdict.won, finalMode: verdict.finalMode },
    outcome: { key, finalState: binding.finalStateFor(key, log) },
    practice: { origin: 'STAR_SYSTEM_HUB' },
  };
}

/** A held idle loss; like the engine, a loss carries no final state. */
function heldLoss(kind: string): PendingMinigameResult {
  const binding = bindingFor(kind);
  const key = runKey(kind);
  const verdict = binding.judge(key, { steps: binding.maxSteps, events: [] });
  return {
    result: { kind: binding.kind, context: '', won: verdict.won, finalMode: verdict.finalMode },
    outcome: { key },
    practice: { origin: 'STAR_SYSTEM_HUB' },
  };
}

function runKey(kind: string): string {
  return `${UAT_SEED}::${kind}::fullscreen::1`;
}

function practiceRun(kind: string, pendingResult?: PendingMinigameResult): GameState {
  const binding = bindingFor(kind);
  return {
    ...hubSeed,
    gamePhase: 'MINIGAME',
    activeHop: hopN1toN2,
    minigames: {
      attempts: {},
      lastAssist: null,
      active: {
        kind: binding.kind,
        key: runKey(kind),
        attempt: 1,
        traits: binding.traits,
        practice: { origin: 'STAR_SYSTEM_HUB' },
      },
      ...(pendingResult ? { pendingResult } : {}),
    },
  };
}

async function open(page: Page, state: GameState): Promise<void> {
  await seedGameRun(page, { state, lastTimestampMs: Date.now() });
}

async function expectResults(
  page: Page,
  kind: string,
  held: PendingMinigameResult,
  where: string
): Promise<void> {
  await open(page, practiceRun(kind, held));
  const expected = held.result.won ? 'won' : 'lost';
  const results = page.getByTestId('minigame-results');
  await expect(results, `${where}: results show`).toHaveAttribute('data-result', expected);
  await expect(page.getByTestId('minigame-result-emblem')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /^(SUCCESS|FAILED)$/ })).toHaveText(
    held.result.won ? 'SUCCESS' : 'FAILED'
  );
  await expectFullscreenStage(page, where);
  const acknowledge = page.getByRole('button', { name: 'Continue', exact: true });
  await expect(acknowledge).toBeVisible();
  // Under the result, not on the bottom edge a fast tapper's thumb lands on.
  await expect(page.getByTestId('fullscreen-stage-dock'), `${where}: no pinned dock`).toHaveCount(
    0
  );
  const box = await acknowledge.boundingBox();
  const viewport = page.viewportSize();
  if (!box || !viewport) throw new Error(`${where}: no Continue geometry`);
  expect(
    viewport.height - (box.y + box.height),
    `${where}: Continue hugs the bottom`
  ).toBeGreaterThan(BOTTOM_EDGE_MARGIN_PX);
}

for (const screen of SCREENS) {
  test.describe(`${screen.name} ${String(screen.width)}x${String(screen.height)}: minigames render fullscreen`, () => {
    test.use({
      viewport: { width: screen.width, height: screen.height },
      ...(screen.phone ? {} : { isMobile: false, hasTouch: false, deviceScaleFactor: 1 }),
    });

    for (const kind of kinds) {
      test(`${kind}: Instructions, Playing and Results fill the screen, centered and uncut`, async ({
        page,
      }) => {
        const errors: string[] = [];
        page.on('pageerror', (err) => errors.push(err.message));
        await holdMinigameClock(page, 'MINIGAME');

        await open(page, practiceRun(kind));
        await expect(page.getByTestId('minigame-instructions')).toBeVisible();
        await expectFullscreenStage(page, `${kind} instructions`);
        const start = page.getByRole('button', { name: startLabelFor(kind), exact: true });
        await expect(start).toBeVisible();
        await expect(page.getByRole('button', { name: /Flip a Quark/ })).toBeVisible();

        await start.click();
        await expect(page.getByTestId('minigame-instructions')).toHaveCount(0);
        await expect(page.getByTestId('fullscreen-stage-dock')).toHaveCount(0);
        await expectFullscreenStage(page, `${kind} playing`);

        await expectResults(page, kind, heldWin(kind), `${kind} results (win)`);
        await expectResults(page, kind, heldLoss(kind), `${kind} results (loss)`);
        expect(errors).toEqual([]);
      });
    }
  });
}

/**
 * StarBot chat input on iOS portrait (390x844, Chromium + WebKit).
 *
 * iOS Safari zooms any focused input under 16px and can stay zoomed / scrolled after the
 * soft keyboard closes. A real keyboard cannot be driven from Playwright, so this asserts the
 * contracts that prevent it (>= 16px text, 44px target, no viewport scale lock, a shell that
 * never scrolls) and exercises the blur reset against a deliberately displaced scroll offset.
 */
import { test, expect, type Page } from '@playwright/test';
import { seedGameRun } from './helpers/seedIndexedDb';
import { openComms } from './helpers/drawer';
import { expectCleanLayout } from './helpers/layoutAudit';
import { hubSeed } from './helpers/phaseScenarios';

const INPUT_NAME = 'Message to StarBot';

async function openChat(page: Page, seed = hubSeed) {
  await seedGameRun(page, { state: seed, lastTimestampMs: Date.now() });
  await openComms(page, 'StarBot');
  const input = page.getByRole('textbox', { name: INPUT_NAME });
  // Voice-first composer: engines with Web Speech show "Tap to Speak" and keep
  // the text field collapsed behind "Type instead" until the player asks for it.
  const typeInstead = page.getByRole('button', { name: 'Type instead' });
  await expect
    .poll(async () => (await typeInstead.isVisible()) || (await input.isVisible()))
    .toBe(true);
  if (await typeInstead.isVisible()) await typeInstead.click();
  await expect(input).toBeVisible();
  return input;
}

async function viewportState(page: Page) {
  return page.evaluate(() => ({
    scrollY: window.scrollY,
    scale: window.visualViewport?.scale ?? 1,
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
  }));
}

test.describe('StarBot chat input: iOS keyboard zoom/scroll stick (390x844)', () => {
  test('voice-first: a Web Speech browser shows the 48px mic button and no text field until "Type instead"', async ({
    page,
  }) => {
    const supported = await page.evaluate(() => {
      const speechWindow = window as unknown as {
        SpeechRecognition?: unknown;
        webkitSpeechRecognition?: unknown;
      };
      return Boolean(speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition);
    });
    test.skip(!supported, 'Web Speech is not available in this engine');
    await seedGameRun(page, { state: hubSeed, lastTimestampMs: Date.now() });
    await openComms(page, 'StarBot');
    const speak = page.getByRole('button', { name: 'Tap to speak to StarBot' });
    await expect(speak).toBeVisible();
    const box = await speak.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    // Not mounted at all: voice use cannot focus a field or pop the soft keyboard.
    await expect(page.getByRole('textbox', { name: INPUT_NAME })).toHaveCount(0);
    await page.getByRole('button', { name: 'Type instead' }).click();
    await expect(page.getByRole('textbox', { name: INPUT_NAME })).toBeVisible();
  });

  test('input is >= 16px and >= 44px tall; pinch zoom is never locked', async ({ page }) => {
    const input = await openChat(page);
    const metrics = await input.evaluate((el) => ({
      fontSize: parseFloat(getComputedStyle(el).fontSize),
      height: el.getBoundingClientRect().height,
    }));
    expect(metrics.fontSize, 'font-size below 16px makes iOS zoom on focus').toBeGreaterThanOrEqual(
      16
    );
    expect(metrics.height).toBeGreaterThanOrEqual(44);
    const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewport).toContain('viewport-fit=cover');
    expect(viewport).not.toMatch(/user-scalable|maximum-scale/);
  });

  test('the shell is a plain 100dvh column: full height after a type/blur cycle, no size variables', async ({
    page,
  }) => {
    const input = await openChat(page);
    const probe = () =>
      page.evaluate(() => ({
        shellBottom: document.querySelector('main')?.getBoundingClientRect().bottom ?? -1,
        innerHeight: window.innerHeight,
        appHeight: document.documentElement.style.getPropertyValue('--app-height'),
        appOffsetTop: document.documentElement.style.getPropertyValue('--app-offset-top'),
      }));

    await input.click();
    await input.fill('status');
    await input.blur();

    // Dragging the page back into place is the player's fix when iOS leaves the viewport
    // panned, so the shell must stay plain layout (`h-dvh`): nothing JS-sized to fight it.
    await expect
      .poll(async () => {
        const state = await probe();
        return Math.abs(state.shellBottom - state.innerHeight);
      })
      .toBeLessThanOrEqual(2);
    const after = await probe();
    expect(after.appHeight).toBe('');
    expect(after.appOffsetTop).toBe('');
  });

  test('focus, type, blur: layout stays intact at scale 1 and blur leaves the page scroll alone', async ({
    page,
  }) => {
    const input = await openChat(page);
    await expectCleanLayout(page, 'StarBot tab before focus');

    await input.click();
    await expect(input).toBeFocused();
    await input.fill('status');
    await expect(input).toHaveValue('status');
    await expectCleanLayout(page, 'StarBot tab while typing');

    // A page scrolled by iOS while typing: blur must not script the scroll (the Debug log's
    // trace is what shows what iOS itself restores when the keyboard closes).
    await page.evaluate(() => {
      const spacer = document.createElement('div');
      spacer.id = 'e2e-scroll-spacer';
      spacer.style.cssText = 'height:2000px;width:1px;position:absolute;top:0;left:0';
      document.body.append(spacer);
      window.scrollTo(0, 80);
    });
    expect((await viewportState(page)).scrollY).toBeGreaterThan(0);

    await input.blur();
    await expect(input).not.toBeFocused();
    await page.waitForTimeout(300);
    const after = await viewportState(page);
    expect(after.scrollY).toBeGreaterThan(0);
    await page.evaluate(() => document.getElementById('e2e-scroll-spacer')?.remove());
    expect(after.scale).toBe(1);
    expect(after.overflowX).toBeLessThanOrEqual(0);
    await expect(input).toHaveValue('status');
    await expect(page.getByTestId('chat-tab')).toBeVisible();
    await expectCleanLayout(page, 'StarBot tab after blur / keyboard dismiss');
  });

  test('keyboard-open flag hides HUD, drawer header/tab bar and the comms toggle', async ({
    page,
  }) => {
    const input = await openChat(page);
    await expect(page.getByTestId('top-hud-bar')).toBeVisible();
    await expect(page.getByRole('tablist')).toBeVisible();

    // No soft keyboard exists in Playwright: set the tracker's flag directly. The tracker re-checks
    // 350 ms after a focus change and would overwrite the flag, so wait for that check to pass.
    await page.waitForTimeout(400);
    await page.evaluate(() => document.documentElement.setAttribute('data-keyboard-open', 'true'));
    await expect(page.getByTestId('top-hud-bar')).toHaveCount(0);
    await expect(page.getByTestId('bottom-drawer-header')).toHaveCount(0);
    await expect(page.getByRole('tablist')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'StarBot', exact: true })).toHaveCount(0);
    await expect(page.getByTestId('drawer-dock-spacer')).toHaveCount(0);
    await expect(page.getByTestId('chat-feed')).toBeVisible();
    await expect(input).toBeVisible();
    // iOS swallows the first tap on a button while its keyboard is up, so Send/Copy
    // are hidden then; the keyboard's own Send key submits instead.
    await expect(page.getByRole('button', { name: 'Send message' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Copy chat log' })).toHaveCount(0);
    // Hints are for when there is no keyboard to type on: the strip waits until it is gone.
    await expect(page.locator('[aria-label="Suggested commands"]')).toHaveCount(0);

    await page.evaluate(() => document.documentElement.removeAttribute('data-keyboard-open'));
    await expect(page.getByTestId('top-hud-bar')).toBeVisible();
    await expect(page.getByRole('tablist')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();
    await expect(page.locator('[aria-label="Suggested commands"]')).toBeVisible();
  });

  test('suggestion strip: starters, prefix completions, tap keeps focus, 44px chips', async ({
    page,
  }) => {
    // No plotted route: with hubSeed's route to its neighbour already plotted, the
    // planner blocks every `select` (each path doubles back), so no completion is
    // offered — suggestions are only shown when they really plan in this state.
    const input = await openChat(page, { ...hubSeed, activeRoute: [] });
    await expect(input).toHaveAttribute('placeholder', 'Type a command… try "help"');

    // Empty draft: one-tap starters in the single row above the input.
    const chip = page.getByRole('button', { name: 'status', exact: true });
    await expect(chip).toBeVisible();
    const box = await chip.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await expectCleanLayout(page, 'suggestion starters');

    // Typing a prefix swaps in completions for the canonical command phrases.
    await input.click();
    await input.fill('sel');
    const completion = page.getByRole('button', { name: 'select <system>' });
    await expect(completion).toBeVisible();
    await expect(page.getByRole('button', { name: 'status', exact: true })).toHaveCount(0);

    // Tapping a completion inserts it, keeps the keyboard up, selects the placeholder.
    await completion.click();
    await expect(input).toHaveValue('select <system>');
    await expect(input).toBeFocused();
    const selection = await input.evaluate((el: HTMLInputElement) => ({
      start: el.selectionStart,
      end: el.selectionEnd,
    }));
    expect(selection).toEqual({ start: 'select '.length, end: 'select <system>'.length });

    // Free text (a system name) matches nothing: the strip hands its height back.
    await input.fill('select kepler');
    await expect(page.locator('[aria-label="Suggested commands"]')).toHaveCount(0);
    await expectCleanLayout(page, 'suggestion strip hidden for free text');

    // With the hubSeed route plotted, every `select` doubles back over it, so the
    // planner blocks them all and the strip offers no completions for the prefix.
    const routedInput = await openChat(page, hubSeed);
    await routedInput.click();
    await routedInput.fill('sel');
    await expect(page.getByRole('button', { name: 'select <system>' })).toHaveCount(0);
  });

  test('the shell never scrolls; only the chat feed does', async ({ page }) => {
    await openChat(page);
    const overflow = await page.evaluate(() => {
      const style = (testId: string) => {
        const el = document.querySelector(`[data-testid="${testId}"]`);
        return el ? getComputedStyle(el) : null;
      };
      return {
        chatTab: style('chat-tab')?.overflowY,
        feed: style('chat-feed')?.overflowY,
        // Not every WebKit build exposes overscroll-behavior; the class is unit-tested too.
        feedContain: CSS.supports('overscroll-behavior-y', 'contain')
          ? // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- getPropertyValue returns '' (not nullish) when the property is unset
            style('chat-feed')?.getPropertyValue('overscroll-behavior-y') || 'contain'
          : 'contain',
        drawer: style('bottom-drawer')?.overflowY,
      };
    });
    expect(overflow).toEqual({
      chatTab: 'hidden',
      feed: 'auto',
      feedContain: 'contain',
      drawer: 'hidden',
    });
  });
});

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { exportSave } from '@/lib/persistence';

const editor = (page: Page) => page.locator('.cm-content');

async function replaceEditorText(page: Page, text: string): Promise<void> {
  const input = editor(page);
  await input.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await input.evaluate((element, pasted) => {
    const data = new DataTransfer();
    data.setData('text/plain', pasted);
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    );
  }, text);
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readTruthJson(page: Page): Promise<Record<string, unknown>> {
  const raw = await page.getByLabel('Engine truth JSON').textContent();
  const parsed: unknown = JSON.parse(raw ?? '{}');
  if (!isObjectRecord(parsed)) {
    throw new Error('Engine truth JSON is not an object');
  }
  return parsed;
}

async function readScriptViewJson(page: Page): Promise<Record<string, unknown>> {
  const raw = await page.getByLabel('Script view JSON').textContent();
  const parsed: unknown = JSON.parse(raw ?? '{}');
  if (!isObjectRecord(parsed)) {
    throw new Error('Script view JSON is not an object');
  }
  return parsed;
}

test.describe('PyBotIDE simulation, truth pane, fork and accessibility', () => {
  test('Trial run shows command, planned action, instructions and memory preview without advancing clock', async ({
    page,
  }) => {
    await page.goto('./');
    const truthBefore = await readTruthJson(page);
    const clockBefore = truthBefore.elapsedSeconds;

    await replaceEditorText(
      page,
      'from pybot.commands import enter_market\nfrom pybot.state import memory\ndef main():\n    memory["k"] = 1\n    return enter_market()\n'
    );
    await page.getByRole('button', { name: 'Trial run' }).click();

    const consolePanel = page.getByRole('region', { name: 'Console and last command' });
    await expect(consolePanel).toContainText('Trial run:');
    await expect(consolePanel).toContainText(/Instructions: \d+/);
    await expect(consolePanel).toContainText(/Command: .*enter_market/);
    await expect(consolePanel).toContainText(/Actions:/);

    const memoryPanel = page.getByRole('region', { name: 'Memory' });
    await expect(memoryPanel.getByText('Trial preview')).toBeVisible();
    await expect(memoryPanel.getByLabel('Memory JSON')).toContainText('"k": 1');

    const truthAfter = await readTruthJson(page);
    expect(truthAfter.elapsedSeconds).toBe(clockBefore);
  });

  test('Stepping ten times advances clock, updates script view and truth pane shows more than projection', async ({
    page,
  }) => {
    await page.goto('./');
    const truthBefore = await readTruthJson(page);
    const viewBefore = JSON.stringify(await readScriptViewJson(page));
    const clockBefore =
      typeof truthBefore.elapsedSeconds === 'number' ? truthBefore.elapsedSeconds : 0;

    await replaceEditorText(
      page,
      'from pybot.state import memory\ndef main():\n    n = memory.get("n", 0) + 1\n    memory["n"] = n\n    return None\n'
    );

    const stepButton = page.getByRole('button', { name: 'Step', exact: true });
    for (let i = 0; i < 10; i += 1) {
      await stepButton.click();
    }

    await expect(page.getByLabel('Memory JSON')).toContainText('"n": 10');
    const truthAfter = await readTruthJson(page);
    const viewAfter = JSON.stringify(await readScriptViewJson(page));
    const clockAfter =
      typeof truthAfter.elapsedSeconds === 'number' ? truthAfter.elapsedSeconds : 0;

    expect(clockAfter).toBeGreaterThan(clockBefore);
    expect(viewAfter).not.toBe(viewBefore);

    const totalNodes =
      typeof truthAfter.universeNodeCount === 'number' ? truthAfter.universeNodeCount : 0;
    const revealedNodes =
      typeof truthAfter.revealedNodeCount === 'number' ? truthAfter.revealedNodeCount : 0;
    expect(totalNodes).toBeGreaterThan(revealedNodes);
  });

  test('division by zero faults cleanly, shows location/stack and Copy dump captures bounded JSON', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            document.documentElement.dataset.copiedDump = text;
            await Promise.resolve();
          },
        },
      });
    });

    await page.goto('./');
    await replaceEditorText(page, 'def main():\n    x = 1 // 0\n    return None\n');
    await page.getByRole('button', { name: 'Step', exact: true }).click();

    const consolePanel = page.getByRole('region', { name: 'Console and last command' });
    await expect(consolePanel.getByText('FAULT', { exact: true })).toBeVisible();
    const alert = consolePanel.getByRole('alert');
    await expect(alert).toContainText('ZeroDivisionError');
    await expect(alert).toContainText(/Line 2, Col \d+/);
    await expect(alert.getByRole('list', { name: 'Call stack' })).toBeVisible();

    await alert.getByRole('button', { name: 'Copy dump' }).click();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.copiedDump ?? ''))
      .not.toBe('');

    const rawDump = await page.evaluate(() => document.documentElement.dataset.copiedDump ?? '');
    expect(Buffer.byteLength(rawDump, 'utf8')).toBeLessThanOrEqual(131_072);
    const dump: unknown = JSON.parse(rawDump);
    expect(dump).toEqual(
      expect.objectContaining({
        source: expect.stringContaining('1 // 0'),
        fault: expect.objectContaining({ kind: 'ZeroDivisionError' }),
        memory: expect.any(Object),
        lastCommands: expect.any(Array),
        seed: expect.any(String),
        phase: expect.any(String),
      })
    );
  });

  test('Fork save loads an exported save JSON and starts the viewer at that game state', async ({
    page,
  }) => {
    const initial = createInitialGameState('fork-e2e-seed');
    const saveJson = exportSave(initial, 1_700_000_000_000);

    await page.goto('./');
    await page.getByRole('button', { name: 'Fork save' }).click();

    const dialog = page.getByRole('dialog', { name: 'Fork from save' });
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type="file"]').setInputFiles({
      name: 'fork-e2e-save.json',
      mimeType: 'application/json',
      buffer: Buffer.from(saveJson, 'utf8'),
    });
    await expect(dialog).toBeHidden();

    const truth = await readTruthJson(page);
    expect(truth.originalSeed).toBe('fork-e2e-seed');
    expect(truth.credits).toBe(initial.credits);
    expect(truth.currentLocationId).toBe(initial.currentLocationId);
  });

  test('Engine truth pane declares "scripts cannot see this" and is read-only', async ({
    page,
  }) => {
    await page.goto('./');
    const truthPane = page.getByRole('region', { name: 'Engine truth' });
    await expect(truthPane).toBeVisible();
    await expect(truthPane.getByText('scripts cannot see this')).toBeVisible();
    await expect(truthPane.getByRole('textbox')).toHaveCount(0);
    await expect(truthPane.locator('textarea, input, [contenteditable="true"]')).toHaveCount(0);
  });

  test('axe-core reports no critical or serious accessibility violations on main IDE and Reference panel', async ({
    page,
  }) => {
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'PyBotIDE' })).toBeVisible();

    const scanPage = async () => {
      const result = await new AxeBuilder({ page }).analyze();
      return result.violations.filter(
        (violation) => violation.impact === 'critical' || violation.impact === 'serious'
      );
    };

    expect(await scanPage()).toEqual([]);

    await page.getByRole('button', { name: 'Reference' }).click();
    await expect(page.getByRole('region', { name: 'Reference' })).toBeVisible();

    expect(await scanPage()).toEqual([]);
  });
});

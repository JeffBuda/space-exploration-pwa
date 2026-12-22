import { expect, test, type Page } from '@playwright/test';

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

const DEBUGGER_SCRIPT = [
  'from pybot.debug import breakpoint, watch, dump_memory',
  'from pybot.log import emit',
  'from pybot.memory import set',
  '',
  'def double(n):',
  '    doubled = n * 2',
  '    tags = [n, doubled]',
  '    breakpoint()',
  '    return doubled',
  '',
  'def main():',
  '    x = 7',
  '    set("last", x)',
  '    emit("probe scan ok")',
  '    watch(x)',
  '    dump_memory()',
  '    y = double(x)',
  '    watch(y)',
  '    return None',
  '',
].join('\n');

test.describe('PyBotIDE Visual Studio-style debugger workbench', () => {
  test('Seed selector, breakpoint() pause, Locals expansion, Call Stack frame swap, Next Step, ChatBot, and Log filters', async ({
    page,
  }) => {
    await page.goto('./');

    // 1. Universe Seed selector deterministically rebuilds engine universe
    const truthBefore = await page.getByLabel('Engine truth JSON').textContent();
    const seedField = page.getByRole('textbox', { name: 'Seed' });
    await seedField.fill('7777');
    await page.getByRole('button', { name: 'New seed' }).click();
    const truthAfter = await page.getByLabel('Engine truth JSON').textContent();
    expect(truthAfter).not.toBe(truthBefore);

    // 2. Run script with breakpoint() + helper function
    await replaceEditorText(page, DEBUGGER_SCRIPT);
    await page.getByRole('button', { name: 'Run', exact: true }).click();

    // Active line highlighted at breakpoint() on line 8
    const activeLine = page.locator('.cm-debug-active-line');
    await expect(activeLine).toHaveAttribute('data-debug-active-line', '8');

    // Locals pane shows double's locals and expands list
    const locals = page.getByRole('region', { name: 'Locals' });
    await expect(locals).toContainText('doubled');
    await expect(locals).toContainText('14');
    await locals.getByRole('button', { name: 'Inspect tags' }).click();
    await expect(locals.getByRole('list', { name: 'tags items' })).toContainText('[1] 14');

    // Memory pane shows byte-size meter and live memory
    const memory = page.getByRole('region', { name: 'Memory' });
    await expect(memory).toContainText(/\/ 65536 B/);
    await expect(memory.getByLabel('Memory JSON')).toContainText('"last": 7');

    // Call Stack shows double (#0) and main (#1); clicking main swaps Locals & editor line
    const stack = page.getByRole('region', { name: 'Call Stack' });
    await expect(stack).toContainText('#0 double');
    await expect(stack).toContainText('#1 main');
    await stack.getByRole('button', { name: /#1 main/ }).click();
    await expect(locals).toContainText('x');
    await expect(locals).not.toContainText('doubled');
    await expect(activeLine).toHaveAttribute('data-debug-active-line', '17');

    // Next Step advances to line 9 (`return doubled`)
    await page.getByRole('button', { name: 'Next Step' }).click();
    await expect(activeLine).toHaveAttribute('data-debug-active-line', '9');

    // Run continues to completion and clears paused highlight
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(activeLine).toHaveCount(0);

    // 3. StarBot ChatBot executes direct and 2-step confirmed commands against integrated engine
    const chat = page.getByRole('region', { name: 'StarBot Chat' });
    const chatInput = chat.getByRole('textbox', { name: 'StarBot command' });
    await chatInput.fill('market');
    await chat.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByLabel('Engine truth JSON')).toContainText(
      '"gamePhase": "SPACEPORT_MARKET"'
    );

    await chatInput.fill('buy 1 recon probe');
    await chat.getByRole('button', { name: 'Send' }).click();
    await expect(chat.getByRole('group', { name: 'Pending confirmation' })).toBeVisible();
    await chat.getByRole('button', { name: 'Confirm' }).click();
    await expect(chat.getByRole('group', { name: 'Pending confirmation' })).toBeHidden();

    // 4. Log Output filters by PythonVM, Probe, and Fault
    const logPane = page.getByRole('region', { name: 'Log Output' });
    const filter = logPane.getByLabel('Log category filter');
    await filter.selectOption('pythonvm');
    await expect(logPane.getByRole('log', { name: 'Log entries' })).toContainText(
      'debug.breakpoint'
    );
    await filter.selectOption('probe');
    await expect(logPane.getByRole('log', { name: 'Log entries' })).toContainText('probe scan ok');

    await replaceEditorText(page, 'def main():\n    x = 1 // 0\n    return None\n');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await filter.selectOption('fault');
    await expect(logPane.getByRole('log', { name: 'Log entries' })).toContainText(
      'ZeroDivisionError'
    );
  });
});

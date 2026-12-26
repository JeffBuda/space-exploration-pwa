// Its own file: simulation.spec.ts imports @/lib/persistence, which needs import.meta.env and does not load under Playwright.
import { expect, test, type Page } from '@playwright/test';

async function replaceEditorText(page: Page, text: string): Promise<void> {
  const input = page.locator('.cm-content');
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

test('the Game log lists a Trial run under PythonVM and opens every instruction the VM ran', async ({
  page,
}) => {
  await page.goto('./');
  await replaceEditorText(
    page,
    'from pybot.v1 import enter_market\ndef main():\n    return enter_market()\n'
  );
  await page.getByRole('button', { name: 'Trial run' }).click();
  const consoleText = await page.getByRole('region', { name: 'Console' }).innerText();
  const spent = /Instructions: (\d+)/.exec(consoleText)?.[1];
  expect(spent).toBeDefined();

  const log = page.getByRole('region', { name: 'Game log' });
  await log.getByLabel('Filter by type').selectOption('pythonvm');
  const run = log.getByTestId('vm-run');
  await expect(run).toContainText(/#1 Trial ok .*enter_market/);
  await expect(run).toContainText(`· ${spent ?? ''} instructions`);

  await run.getByRole('button', { name: /^Show \d+ trace entries$/ }).click();
  await expect(run.getByLabel('Instruction trace')).toContainText('#00001');
});

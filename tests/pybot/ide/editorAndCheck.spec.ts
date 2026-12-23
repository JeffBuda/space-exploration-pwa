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

test.describe('PyBotIDE editor, Check, indentation and Reference', () => {
  test('syntax error shows badge, Problems line and lint squiggle; fixing clears all', async ({
    page,
  }) => {
    await page.goto('./');
    await expect(page.getByRole('banner').getByText('Check passes')).toBeVisible();

    await replaceEditorText(page, 'def main():\n    x = (\n    return None\n');

    await expect(page.getByRole('banner').getByText(/1 to fix/)).toBeVisible();
    const problems = page.getByRole('list', { name: 'Problems' });
    await expect(problems).toBeVisible();
    await expect(problems).toContainText(/Line [1-3], column \d+:/);
    await expect.poll(() => page.locator('.cm-lintRange').count()).toBeGreaterThan(0);

    await replaceEditorText(page, 'def main():\n    return None\n');

    await expect(page.getByRole('banner').getByText('Check passes')).toBeVisible();
    await expect(problems).toBeHidden();
    await expect(page.getByText('No problems. The script passes Check.')).toBeVisible();
    await expect(page.locator('.cm-lintRange')).toHaveCount(0);
  });

  test('unsupported f-string construct shows message and link to the language ladder', async ({
    page,
  }) => {
    await page.goto('./');
    await expect(page.getByRole('banner').getByText('Check passes')).toBeVisible();
    await replaceEditorText(page, 'def main():\n    msg = f"hello"\n    return None\n');

    const problems = page.getByRole('list', { name: 'Problems' });
    await expect(problems).toBeVisible();
    await expect(problems).toContainText(/not supported/i);

    const ladderLink = problems.getByRole('link', { name: 'See the language ladder' });
    await expect(ladderLink).toBeVisible();
    await expect(ladderLink).toHaveAttribute(
      'href',
      '/space-exploration-pwa/pybot-docs/LANGUAGE/#10-the-ladder-after-v1'
    );
  });

  test('Tab inserts 4 spaces, Enter preserves indent, pasted tabs convert to spaces, whitespace toggles', async ({
    page,
  }) => {
    await page.goto('./');
    await expect(page.getByRole('banner').getByText('Check passes')).toBeVisible();
    await replaceEditorText(page, '');

    const input = editor(page);
    await input.click();
    await page.keyboard.type('def main():');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.type('x = 1');
    await page.keyboard.press('Enter');
    await page.keyboard.type('return None');

    const typedText = await input.evaluate((element) => element.textContent ?? '');
    expect(typedText).toContain('    x = 1');
    expect(typedText).toContain('    return None');

    await replaceEditorText(page, 'def main():\n\treturn 1\n');
    const pastedText = await input.evaluate((element) => element.textContent ?? '');
    expect(pastedText).not.toContain('\t');
    expect(pastedText).toContain('    return 1');

    const whitespaceButton = page.getByRole('button', { name: 'Whitespace' });
    await expect(whitespaceButton).toHaveAttribute('aria-pressed', 'false');
    await whitespaceButton.click();
    await expect(whitespaceButton).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.cm-highlightSpace').first()).toBeVisible();
  });

  test('Reference button opens tabs for Commands, Queries & Helpers, Globals and Language', async ({
    page,
  }) => {
    await page.goto('./');
    const initialUrl = page.url();

    const refButton = page.getByRole('button', { name: 'Reference', exact: true });
    await expect(refButton).toHaveAttribute('aria-pressed', 'false');
    await refButton.click();
    await expect(refButton).toHaveAttribute('aria-pressed', 'true');

    const panel = page.getByRole('region', { name: 'Reference' });
    await expect(panel).toBeVisible();

    const commandsTab = panel.getByRole('tab', { name: 'Commands' });
    const queriesTab = panel.getByRole('tab', { name: 'Queries & Helpers' });
    const globalsTab = panel.getByRole('tab', { name: 'Globals' });
    const languageTab = panel.getByRole('tab', { name: 'Language' });

    await expect(commandsTab).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByRole('list', { name: 'Commands reference' })).toBeVisible();

    await queriesTab.click();
    await expect(queriesTab).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByRole('region', { name: 'Native queries' })).toBeVisible();
    await expect(panel.getByRole('region', { name: 'Helper library' })).toBeVisible();

    await globalsTab.click();
    await expect(globalsTab).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByRole('list', { name: 'Globals reference' })).toBeVisible();

    await languageTab.click();
    await expect(languageTab).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByRole('link', { name: 'Language Guide' })).toBeVisible();

    expect(page.url()).toBe(initialUrl);
  });
});

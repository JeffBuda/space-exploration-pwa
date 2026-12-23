import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

/** Reads the library straight from the browser's IndexedDB, so a save can be awaited without guessing at timing. */
async function storedScripts(page: Page): Promise<readonly unknown[]> {
  return page.evaluate(
    () =>
      new Promise<readonly unknown[]>((resolve, reject) => {
        const open = indexedDB.open('pybot-ide');
        open.addEventListener('error', () =>
          reject(open.error ?? new Error('IndexedDB could not open'))
        );
        open.addEventListener('success', () => {
          const database = open.result;
          const read = database.transaction('scripts', 'readonly').objectStore('scripts').getAll();
          read.addEventListener('success', () => {
            database.close();
            resolve(read.result);
          });
          read.addEventListener('error', () =>
            reject(read.error ?? new Error('IndexedDB read failed'))
          );
        });
      })
  );
}

const editor = (page: Page) => page.locator('.cm-content');
const saveButton = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });

test.describe('PyBotIDE library in a real browser', () => {
  test('first load opens the starter script, passes Check and logs no errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'PyBotIDE' })).toBeVisible();
    await expect(editor(page)).toContainText('def main():');
    await expect(page.getByRole('banner').getByText('Check passes')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a renamed script with an edit is still there after a reload', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'New script' }).click();
    await expect(editor(page)).toContainText('survey_or_hold');
    await page.getByRole('button', { name: 'Rename' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename script' });
    await dialog.getByRole('textbox', { name: 'Script name' }).fill('Hauling loop');
    await dialog.getByRole('button', { name: 'Rename' }).click();
    await editor(page).fill('def main():\n    return 42\n');
    await saveButton(page).click();
    await expect
      .poll(() => storedScripts(page))
      .toContainEqual(
        expect.objectContaining({ name: 'Hauling loop', source: 'def main():\n    return 42\n' })
      );

    await page.reload();
    await page
      .getByRole('combobox', { name: 'Open a closed script' })
      .selectOption({ label: 'Hauling loop' });
    await expect(editor(page)).toContainText('return 42');
  });

  test('export downloads the open script, and importing that file gives back the same text', async ({
    page,
  }) => {
    const text = 'def main():\n    return 7\n';
    await page.goto('./');
    await editor(page).fill(text);
    await saveButton(page).click();
    await expect
      .poll(() => storedScripts(page))
      .toContainEqual(expect.objectContaining({ source: text }));

    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('starter-script.py');
    const path = await download.path();
    const bytes = await readFile(path ?? '');
    expect(bytes.toString('utf8')).toBe(text);

    await page.getByRole('button', { name: 'Import' }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'text/x-python',
      buffer: bytes,
    });
    await expect(page.getByRole('tab', { name: /starter script/i })).toHaveCount(2);
    await expect(page.getByRole('tab', { name: /starter script/i }).last()).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(editor(page)).toContainText('return 7');
  });

  test('a script pasted into the import box is added under the pasted name, and kept', async ({
    page,
  }) => {
    const text = 'def main():\n    return 5\n';
    await page.goto('./');
    await page.getByRole('button', { name: 'Import' }).click();
    await page.getByRole('textbox', { name: 'Paste script text' }).evaluate((element, pasted) => {
      const data = new DataTransfer();
      data.setData('text/plain', pasted);
      element.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
      );
    }, text);
    await expect(editor(page)).toContainText('return 5');
    await expect
      .poll(() => storedScripts(page))
      .toContainEqual(expect.objectContaining({ name: 'Pasted script', source: text }));
  });

  test('when storage cannot open, the IDE still works and says the library is not saved', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      indexedDB.open = () => {
        throw new DOMException('storage is blocked', 'UnknownError');
      };
    });
    await page.goto('./');
    await expect(page.getByRole('status')).toContainText('Scripts are not saved in this browser');
    await expect(page.getByText('Not saved', { exact: true })).toBeVisible();
    await expect(editor(page)).toContainText('def main():');
  });
});

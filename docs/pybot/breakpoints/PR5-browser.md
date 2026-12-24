# PR 5: Browser journey and accessibility scan for the debugger

Part of [BREAKPOINTS.md](../BREAKPOINTS.md). Read [RULES.md](RULES.md) first; it applies to every step below.

## Prompt to paste

```text
You are building PR 5 of docs/pybot/BREAKPOINTS.md on Haiku 5.5.
1. Read docs/pybot/breakpoints/RULES.md completely, then this whole runbook, before you change anything.
2. Carry out the steps below in order. Copy the code exactly (the copy rule in RULES.md section 1).
3. Run the checks where the steps say to, and compare the numbers with the ones written here.
4. Stop and report at the first STOP condition in RULES.md section 6.
5. Finish with RULES.md section 5. Open a Draft PR and arm auto-merge. Do not start another PR.
```

## Facts

|             |                                          |
| ----------- | ---------------------------------------- |
| Branch      | `pybot/ide-breakpoints-5-browser`        |
| Starts from | `origin/main`                            |
| Files       | `tests/pybot/ide/debugger.spec.ts` (new) |

## Step 0. Prepare

Before anything else, confirm PR 4 is merged into `main`:

```bash
git fetch origin
git grep -n "export function DebuggerPane" origin/main -- src/pybot-ide/ui/DebuggerPane.tsx
```

That command must print at least one line. If it prints nothing, STOP: PR 4 has not merged yet.

```bash
git checkout -b pybot/ide-breakpoints-5-browser origin/main
```

If `node_modules` is missing, run `npm ci`.

## Step 1. Write the test

**Step 1. Create `tests/pybot/ide/debugger.spec.ts`** with exactly this content (the whole file).

```ts
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SOURCE = [
  'from pybot.v1 import memory',
  'from pybot.v1.debug import breakpoint',
  '',
  'def helper(v):',
  '    out = v + 1',
  '    memory["h"] = out',
  '    return out',
  '',
  'def main():',
  '    a = 10',
  '    b = helper(a)',
  '    breakpoint()',
  '    memory["b"] = b',
  '    return None',
  '',
].join('\n');

const editor = (page: Page) => page.locator('.cm-content');
const region = (page: Page, name: string) => page.getByRole('region', { name });
const controls = (page: Page) => page.getByRole('group', { name: 'Debug controls' });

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

async function elapsedSeconds(page: Page): Promise<unknown> {
  const raw = await page.getByLabel('Engine truth JSON').textContent();
  const parsed: unknown = JSON.parse(raw ?? '{}');
  return typeof parsed === 'object' && parsed !== null && 'elapsedSeconds' in parsed
    ? parsed.elapsedSeconds
    : undefined;
}

test.describe('PyBotIDE debugger', () => {
  test('a clicked breakpoint pauses the script and the panes show its state until Stop or Continue', async ({
    page,
  }) => {
    await page.goto('./');
    await replaceEditorText(page, SOURCE);
    const clockBefore = await elapsedSeconds(page);

    await page.locator('.cm-lineNumbers .cm-gutterElement', { hasText: /^6$/ }).click();
    await expect(page.locator('.cm-breakpoint-line')).toHaveCount(1);

    await page.getByRole('button', { name: 'Debug', exact: true }).click();
    await expect(controls(page).getByText('Paused at line 6 (breakpoint)')).toBeVisible();
    await expect(region(page, 'Call stack').getByRole('button')).toHaveText([
      'helper · line 6',
      'main · line 11',
    ]);
    await expect(region(page, 'Locals of helper')).toContainText('out');
    await expect(region(page, 'Memory')).toContainText('No key has changed since the run began.');
    await expect(region(page, 'Engine truth').getByText('Frozen while paused')).toBeVisible();
    expect(await elapsedSeconds(page)).toBe(clockBefore);

    await editor(page).click();
    await page.keyboard.type('zzz');
    await expect(editor(page)).not.toContainText('zzz');

    await controls(page).getByRole('button', { name: 'Step Out' }).click();
    await expect(controls(page).getByText(/Paused at line 12/)).toBeVisible();
    await expect(region(page, 'Memory')).toContainText('Changed since the run began: h');
    await controls(page).getByRole('button', { name: 'Step Back' }).click();
    await expect(controls(page).getByText(/Paused at line 6/)).toBeVisible();

    await controls(page).getByRole('button', { name: 'Continue' }).click();
    await expect(
      controls(page).getByText(/Paused at line 12 \(breakpoint\(\) call\)/)
    ).toBeVisible();
    await controls(page).getByRole('button', { name: 'Continue' }).click();
    await expect(region(page, 'Call stack')).toBeHidden();
    await expect(region(page, 'Console')).toContainText('Trial run: ok');
    expect(await elapsedSeconds(page)).toBe(clockBefore);
  });

  test('Stop leaves the script editable and removes the Debugger pane', async ({ page }) => {
    await page.goto('./');
    await replaceEditorText(page, SOURCE);
    await page.getByRole('button', { name: 'Step Into' }).click();
    await expect(region(page, 'Debugger')).toBeVisible();
    await controls(page).getByRole('button', { name: 'Stop' }).click();
    await expect(region(page, 'Debugger')).toBeHidden();
    await editor(page).click();
    await page.keyboard.type('# note');
    await expect(editor(page)).toContainText('# note');
  });

  test('the paused workbench has no critical or serious accessibility violations', async ({
    page,
  }) => {
    await page.goto('./');
    await replaceEditorText(page, SOURCE);
    await page.getByRole('button', { name: 'Debug', exact: true }).click();
    await expect(region(page, 'Debugger')).toBeVisible();

    const result = await new AxeBuilder({ page }).analyze();
    const serious = result.violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious'
    );
    expect(serious).toEqual([]);
  });
});
```

## Checks for this PR

```bash
npx prettier --write tests/pybot/ide/debugger.spec.ts
npx tsc --noEmit
npx eslint tests/pybot/ide/debugger.spec.ts
PYBOT_IDE_PORT=4391 npx playwright test -c playwright.pybot-ide.config.ts tests/pybot/ide/debugger.spec.ts
```

Expected: **3 passed** (Chromium). Then run the whole IDE suite once:

```bash
PYBOT_IDE_PORT=4391 npx playwright test -c playwright.pybot-ide.config.ts --grep-invert deployed
```

Expected: **18 passed**.

The journey clicks a real line number to set a breakpoint, runs Debug, checks the Call stack and Locals, edits are refused while paused, steps out and back, continues to the end, and checks the Console. A third test scans the paused workbench with axe for critical and serious violations.

Commit message: `test(pybot-ide): browser journey and accessibility scan for the debugger`.

## Pull request description to use

Title: `test(pybot-ide): browser journey and accessibility scan for the debugger`

````markdown
Adds the Playwright journey that PLAN.md section 8 asks for: click a line number to set a breakpoint, Debug, inspect Call stack, Locals and Memory, step, step back, continue to the end. Also scans the paused workbench with axe.

## Pull Request Explanation

```text
test 1: set breakpoint by clicking line number 6 -> Debug -> assert stack, locals, memory, frozen engine panes, editor refuses typing
        -> Step Out -> Step Back -> Continue (breakpoint() call) -> Continue (finished, Console says Trial run: ok); the engine clock never moves
test 2: Step Into -> Stop -> editor is editable again
test 3: axe on the paused workbench: no critical or serious violations
```

```mermaid
sequenceDiagram
  participant T as Playwright
  participant IDE as PyBotIDE
  T->>IDE: paste script, click line number 6
  T->>IDE: Debug
  IDE-->>T: Paused at line 6, stack, locals
  T->>IDE: Step Out, Step Back, Continue, Continue
  IDE-->>T: Console: Trial run: ok
```

### Risks and gaps

- Test only; no product code changes.
- Runs in the PyBotIDE Playwright config, which builds the IDE first.
- `deployedPath.spec.ts` fails on Windows with `spawnSync npm ENOENT` before and after; it is excluded locally.

Built on Haiku 5.5 (PB-159).

## Code Review Bundle

(paste the output of the pr-audit-handoff skill here, run once)
````

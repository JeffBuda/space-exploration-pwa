/** Tests for the no-synthetic-clicks lint rule (P-08). */

import { RuleTester } from 'eslint';
import { describe, it } from 'vitest';
import rule from '../../eslint-rules/no-synthetic-clicks.cjs';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
});

// Real locator clicks are the required pattern; non-click synthetic events
// and dynamic event types have no real-gesture equivalent to ban, and
// reads/writes inside evaluate are fine — only clicks are banned.
const valid = [
  'await locator.click();',
  "await page.getByRole('button', { name: 'Play' }).click();",
  'await locator.click({ timeout: 500 });',
  "document.dispatchEvent(new Event('visibilitychange'));",
  "input.dispatchEvent(new Event('input', { bubbles: true }));",
  "await locator.dispatchEvent('keydown', { key: 'Enter' });",
  'await locator.dispatchEvent(eventName);',
  'await page.evaluate(() => document.title);',
  'const boxes = await page.evaluate(() => el.getBoundingClientRect());',
];

const syntheticDispatch = [
  "await locator.dispatchEvent('click');",
  "await locator.dispatchEvent('click', undefined, { timeout: 1000 });",
  'await locator.dispatchEvent("click");',
  'await locator.dispatchEvent(`click`);',
  "el.dispatchEvent(new MouseEvent('click', { bubbles: true }));",
  "el.dispatchEvent(new PointerEvent('click'));",
  "el.dispatchEvent(new Event('click'));",
];

const domClick = [
  "await page.evaluate(() => document.querySelector('button').click());",
  'await page.evaluate((el) => el.click());',
  'await locator.evaluate((el) => el.click());',
  "document.querySelector('button').click();",
  "document.getElementById('play').click();",
];

const invalidFor = (messageId) => (code) => ({ code, errors: [{ messageId }] });

tester.run('no-synthetic-clicks', rule, {
  valid: valid.map((code) => ({ code })),
  invalid: [
    ...syntheticDispatch.map(invalidFor('syntheticDispatch')),
    ...domClick.map(invalidFor('domClick')),
  ],
});

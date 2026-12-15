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

tester.run('no-synthetic-clicks', rule, {
  valid: [
    // Real locator clicks are the required pattern.
    { code: 'await locator.click();' },
    { code: "await page.getByRole('button', { name: 'Play' }).click();" },
    { code: 'await locator.click({ timeout: 500 });' },
    // Non-click synthetic events have no real-gesture equivalent.
    { code: "document.dispatchEvent(new Event('visibilitychange'));" },
    { code: "input.dispatchEvent(new Event('input', { bubbles: true }));" },
    { code: "await locator.dispatchEvent('keydown', { key: 'Enter' });" },
    // Dynamic event types are not provably clicks.
    { code: 'await locator.dispatchEvent(eventName);' },
    // Reads/writes inside evaluate are fine; only clicks are banned.
    { code: 'await page.evaluate(() => document.title);' },
    { code: 'const boxes = await page.evaluate(() => el.getBoundingClientRect());' },
  ],
  invalid: [
    {
      code: "await locator.dispatchEvent('click');",
      errors: [{ messageId: 'syntheticDispatch' }],
    },
    {
      code: "await locator.dispatchEvent('click', undefined, { timeout: 1000 });",
      errors: [{ messageId: 'syntheticDispatch' }],
    },
    {
      code: 'await locator.dispatchEvent("click");',
      errors: [{ messageId: 'syntheticDispatch' }],
    },
    {
      code: 'await locator.dispatchEvent(`click`);',
      errors: [{ messageId: 'syntheticDispatch' }],
    },
    {
      code: "el.dispatchEvent(new MouseEvent('click', { bubbles: true }));",
      errors: [{ messageId: 'syntheticDispatch' }],
    },
    {
      code: "el.dispatchEvent(new PointerEvent('click'));",
      errors: [{ messageId: 'syntheticDispatch' }],
    },
    {
      code: "el.dispatchEvent(new Event('click'));",
      errors: [{ messageId: 'syntheticDispatch' }],
    },
    {
      code: "await page.evaluate(() => document.querySelector('button').click());",
      errors: [{ messageId: 'domClick' }],
    },
    {
      code: 'await page.evaluate((el) => el.click());',
      errors: [{ messageId: 'domClick' }],
    },
    {
      code: 'await locator.evaluate((el) => el.click());',
      errors: [{ messageId: 'domClick' }],
    },
    {
      code: "document.querySelector('button').click();",
      errors: [{ messageId: 'domClick' }],
    },
    {
      code: "document.getElementById('play').click();",
      errors: [{ messageId: 'domClick' }],
    },
  ],
});

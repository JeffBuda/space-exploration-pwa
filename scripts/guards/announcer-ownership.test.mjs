/** Tests for the announcer-ownership lint rule (GRD-038). */

import { RuleTester } from 'eslint';
import { describe, it } from 'vitest';
import rule from '../../eslint-rules/announcer-ownership.cjs';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
});

const error = [{ messageId: 'liveRegionOutsideAnnouncer' }];
const allowed = [{ allow: ['components/Announcer.tsx'] }];

tester.run('announcer-ownership', rule, {
  valid: [
    { code: '<div role="button" />' },
    { code: '<div aria-label="Status" />' },
    { code: '<div role={role} />' },
    {
      code: '<div aria-live="polite" />',
      options: allowed,
      filename: String.raw`C:\repo\src\components\Announcer.tsx`,
    },
    {
      code: '<div role="status" />',
      options: allowed,
      filename: '/repo/src/components/Announcer.tsx',
    },
  ],
  invalid: [
    { code: '<div aria-live="polite" />', errors: error },
    { code: '<div role="log" />', errors: error },
    { code: '<div role="status" />', errors: error },
    { code: '<div role="alert" />', errors: error },
    { code: "<div role={'status'} />", errors: error },
    { code: '<div role={`alert`} />', errors: error },
    { code: '<div role=" status " />', errors: error },
    {
      code: '<div aria-live="polite" />',
      options: allowed,
      filename: String.raw`C:\repo\src\components\Other.tsx`,
      errors: error,
    },
  ],
});

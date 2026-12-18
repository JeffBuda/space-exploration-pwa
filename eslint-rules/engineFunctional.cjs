/**
 * Engine functional lint.
 *
 * Scope: TypeScript files under src/engine/ plus the forward-looking src/pybot/host/ glob
 * (PyBot host code lands there in Phase 8; the glob is inert until that directory exists). The rules
 * are inert everywhere else, so components, hooks, app, stories and tests keep their existing rules.
 *
 * Tier note: src/engine/ deliberately uses a LIGHTER immutability subset than PyBot's core
 * (docs/pybot/QUALITY.md). PyBot enables no-let, immutable-data, prefer-readonly-type,
 * prefer-immutable-types (ReadonlyDeep), no-classes, no-this-expressions, no-throw-statements,
 * no-try-statements and no-loop-statements. Engine enables only no-let, immutable-data,
 * no-this-expressions and no-classes:
 *
 *   - prefer-immutable-types stays OFF: engine state is already plain/frozen by convention, and
 *     ReadonlyDeep annotation churn would block small engine PRs.
 *   - no-expression-statements, no-return-void, no-conditional-statements and no-loop-statements stay
 *     OFF: engine reducers use legitimate control flow (loops over discoveries, conditionals for
 *     phase transitions, void-returning event handlers), and these rules fight with that.
 *
 * This keeps the rule change scoped and high-signal. If the engine later needs stricter rules, that
 * is a separate lint/ PR, not a suppression here.
 */

const functional = require('eslint-plugin-functional').default;

const PLUGINS = { functional };

/** Engine source (and, prospectively, PyBot host). Test files are not scoped here. */
const ENGINE_FILES = ['src/engine/**/*.ts'];
const PYBOT_HOST_FILES = ['src/pybot/host/**/*.ts'];
const CODE_FILES = [...ENGINE_FILES, ...PYBOT_HOST_FILES];

const budgets = {
  'functional/immutable-data': 'error',
  'functional/no-let': 'error',
  'functional/no-this-expressions': 'error',
  'functional/no-classes': 'error',
};

const TEST_GLOBS = ['**/*.test.{ts,tsx}'];

const blocks = [
  {
    files: CODE_FILES,
    ignores: TEST_GLOBS,
    plugins: PLUGINS,
    rules: budgets,
  },
];

module.exports = { blocks };

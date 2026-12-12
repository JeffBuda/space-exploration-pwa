/**
 * Determinism rules for minigame code, shared by eslint.config.js and its own test.
 * Every list is built here once, so a block can never drop another block's entries
 * (flat config replaces a rule's options instead of merging them).
 */
const MINIGAME_TREES = ['src/engine/minigames', 'src/minigames'];

const ENGINE_GLOBAL_BANS = [
  'localStorage',
  'sessionStorage',
  'window',
  'document',
  'Date',
  'setInterval',
];
// React Native iOS portability: these device bans also keep minigame code reusable
// in a future React Native iOS app, so this list stays a superset of the portable
// engine globals in portableLayers.cjs.
const DEVICE_BANS = [
  ...ENGINE_GLOBAL_BANS,
  'performance',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'setTimeout',
  'clearTimeout',
  'clearInterval',
  'Intl',
  'crypto',
  'navigator',
  'fetch',
  'indexedDB',
  'XMLHttpRequest',
  'WebSocket',
];
const NON_PORTABLE_MATH = [
  'random',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'asinh',
  'acosh',
  'atanh',
  'exp',
  'expm1',
  'log',
  'log1p',
  'log2',
  'log10',
  'pow',
  'cbrt',
  'hypot',
  'fround',
];

const POW_OPERATOR = {
  selector: "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
  message: '`**` can differ between JS engines; multiply instead.',
};
const TO_LOCALE_STRING = {
  selector: "CallExpression[callee.property.name='toLocaleString']",
  message: 'toLocaleString depends on the device locale; format integers by hand.',
};
const NO_IN_PLACE_MUTATION = {
  selector: 'CallExpression[callee.property.name=/^(push|pop|splice|shift|unshift|sort|reverse)$/]',
  message: 'Minigame state is copy-on-write: use spread copies, not in-place array mutation.',
};
const NO_UNBOUNDED_LOOP = {
  selector: 'WhileStatement, DoWhileStatement',
  message: 'A sim step must terminate by construction: use a bounded for loop or no loop.',
};

const banGlobal = (name) => ({
  name,
  message: `${name} is not allowed in minigame code: replay must not depend on the device.`,
});
const banMath = (property) => ({
  object: 'Math',
  property,
  message: `Math.${property} can differ between JS engines. Minigames use only + - * / sqrt abs min max floor round on integers.`,
});

const inTrees = (pattern) => MINIGAME_TREES.map((tree) => `${tree}/${pattern}`);
const TESTS = ['**/*.test.{ts,tsx}'];

const deviceRules = (extraSyntax) => ({
  'no-restricted-globals': ['error', ...DEVICE_BANS.map(banGlobal)],
  'no-restricted-properties': ['error', ...NON_PORTABLE_MATH.map(banMath)],
  'no-restricted-syntax': [
    'error',
    POW_OPERATOR,
    TO_LOCALE_STRING,
    NO_IN_PLACE_MUTATION,
    ...extraSyntax,
  ],
});

/** Flat-config blocks: device independence for every minigame file, plus bounded execution for sims and kit. */
const blocks = [
  { files: inTrees('**/*.ts'), ignores: TESTS, rules: deviceRules([]) },
  {
    files: [...inTrees('**/*.sim.ts'), ...inTrees('**/sim.ts'), ...inTrees('kit/**/*.ts')],
    ignores: TESTS,
    rules: deviceRules([NO_UNBOUNDED_LOOP]),
  },
];

module.exports = { blocks, MINIGAME_TREES };

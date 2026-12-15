/**
 * Custom ESLint rule: no-synthetic-clicks
 *
 * Bans synthetic click dispatch in Playwright e2e tests (scoped to
 * `tests/e2e/**` in eslint.config.js): `locator.dispatchEvent('click')`,
 * `dispatchEvent(new MouseEvent('click'))`, and DOM `.click()` calls inside
 * `page.evaluate(...)` callbacks all fire the handler without hit-testing,
 * so a control clipped, covered or laid out off-screen still "passes".
 * Use a real locator click (`await locator.click()`) instead.
 *
 * A synthetic click that is genuinely unavoidable (e.g. no hit-testable
 * target exists) must carry a reasoned suppression:
 * `// eslint-disable-next-line no-synthetic-clicks/no-synthetic-clicks -- <why>`
 */

const EVALUATE_METHODS = new Set(['evaluate', 'evaluateAll', '$eval', '$$eval']);
const CLICK_EVENT_CONSTRUCTORS = new Set(['Event', 'MouseEvent', 'PointerEvent']);
const DOM_QUERY_METHODS = new Set([
  'querySelector',
  'querySelectorAll',
  'getElementById',
  'getElementsByClassName',
  'getElementsByTagName',
]);

const propertyName = (node) =>
  node?.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier'
    ? node.property.name
    : null;

/** The static type string of a `'click'` literal/template, or null for anything dynamic. */
function clickEventType(arg) {
  if (!arg) return null;
  if (arg.type === 'Literal' && typeof arg.value === 'string') return arg.value;
  if (arg.type === 'TemplateLiteral' && arg.expressions.length === 0) {
    return arg.quasis[0]?.value.cooked ?? null;
  }
  if (
    arg.type === 'NewExpression' &&
    arg.callee.type === 'Identifier' &&
    CLICK_EVENT_CONSTRUCTORS.has(arg.callee.name)
  ) {
    return clickEventType(arg.arguments[0]);
  }
  return null;
}

const isEvaluateCallbackCall = (node) =>
  node?.type === 'CallExpression' &&
  EVALUATE_METHODS.has(propertyName(node.callee)) &&
  node.arguments.some(
    (arg) =>
      arg.type === 'ArrowFunctionExpression' ||
      arg.type === 'FunctionExpression' ||
      arg.type === 'FunctionDeclaration'
  );

const isDomQueryCall = (node) =>
  node?.type === 'CallExpression' && DOM_QUERY_METHODS.has(propertyName(node.callee));

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow synthetic click dispatch in e2e tests; use real locator clicks',
      category: 'Best Practices',
      recommended: true,
    },
    fixable: null,
    schema: [],
    messages: {
      syntheticDispatch:
        'Synthetic click dispatch skips hit-testing, so covered or clipped controls still pass. ' +
        'Use a real locator click (`await locator.click()`) instead; if dispatch is genuinely ' +
        'unavoidable, suppress with a reason: eslint-disable-next-line no-synthetic-clicks/no-synthetic-clicks -- <why>.',
      domClick:
        'DOM `.click()` skips hit-testing, so covered or clipped controls still pass. ' +
        'Use a real locator click (`await locator.click()`) instead; if it is genuinely ' +
        'unavoidable, suppress with a reason: eslint-disable-next-line no-synthetic-clicks/no-synthetic-clicks -- <why>.',
    },
  },

  create(context) {
    // A `.click()` inside a page.evaluate-style callback runs in the page,
    // outside Playwright's hit-testing, whatever the receiver is.
    const inEvaluateCallback = (node) => {
      for (let current = node.parent; current; current = current.parent) {
        if (isEvaluateCallbackCall(current)) return true;
      }
      return false;
    };

    return {
      CallExpression(node) {
        const method = propertyName(node.callee);
        if (!method) return;

        if (method === 'dispatchEvent' && clickEventType(node.arguments[0]) === 'click') {
          context.report({ node, messageId: 'syntheticDispatch' });
          return;
        }

        if (
          method === 'click' &&
          (inEvaluateCallback(node) || isDomQueryCall(node.callee.object))
        ) {
          context.report({ node, messageId: 'domClick' });
        }
      },
    };
  },
};

module.exports = rule;

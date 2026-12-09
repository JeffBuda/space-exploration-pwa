/**
 * Custom ESLint rule: announcer-ownership (GRD-038, A11-005, D-028)
 *
 * Live regions (`aria-live`, `role="log"`, `role="status"`, `role="alert"`) may only be
 * created by the `Announcer`, so sb output stays de-duplicated, ranked, and never a countdown.
 *
 * Option `allow`: path suffixes of files that may own a live region. It lists the
 * `Announcer` file once W10 adds it, and the screens that had live regions before sb (D-008).
 */

const LIVE_ATTRIBUTE = 'aria-live';
const LIVE_ROLES = new Set(['log', 'status', 'alert']);

function normalizePath(filename) {
  return filename.replaceAll('\\', '/');
}

function literalString(valueNode) {
  if (!valueNode) return undefined;
  if (valueNode.type === 'Literal') return valueNode.value;
  if (valueNode.type === 'JSXExpressionContainer' && valueNode.expression.type === 'Literal') {
    return valueNode.expression.value;
  }
  if (
    valueNode.type === 'JSXExpressionContainer' &&
    valueNode.expression.type === 'TemplateLiteral' &&
    valueNode.expression.expressions.length === 0
  ) {
    return valueNode.expression.quasis[0].value.cooked;
  }
  return undefined;
}

function createsLiveRegion(attribute) {
  if (attribute.name.type !== 'JSXIdentifier') return false;
  if (attribute.name.name === LIVE_ATTRIBUTE) return true;
  if (attribute.name.name !== 'role') return false;
  const role = literalString(attribute.value);
  return typeof role === 'string' && LIVE_ROLES.has(role.trim());
}

const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Live regions may only be created by the Announcer.' },
    schema: [
      {
        type: 'object',
        properties: { allow: { type: 'array', items: { type: 'string' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      liveRegionOutsideAnnouncer:
        'Only the Announcer may create live regions (aria-live, role="log|status|alert"). Send the text to the Announcer.',
    },
  },

  create(context) {
    const allow = (context.options[0] && context.options[0].allow) || [];
    const filename = normalizePath(context.filename || '');
    if (allow.some((suffix) => filename.endsWith(suffix))) return {};

    return {
      JSXAttribute(node) {
        if (createsLiveRegion(node))
          context.report({ node, messageId: 'liveRegionOutsideAnnouncer' });
      },
    };
  },
};

module.exports = rule;

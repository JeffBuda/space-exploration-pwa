/**
 * Custom ESLint rule: announcer-ownership
 *
 * Live regions (`aria-live`, `role="log"`, `role="status"`, `role="alert"`) may
 * only be owned by the `Announcer` in `src/starbot/` (GRD-038, D-028). Everywhere
 * else they are forbidden so sb output stays de-duplicated, priority-ranked, and
 * never a countdown.
 *
 * The rule applies to `src/starbot/**`. The allow list starts empty: no sb file
 * may own a live region until the `Announcer` exists (W10). Existing screens are
 * out of scope and keep their own live regions (D-008).
 */

const LIVE_REGION_ATTRIBUTES = new Set(['aria-live']);
const ROLE_LOG_VALUES = new Set(['log', 'status', 'alert']);

/** Files allowed to own live regions. Empty until W10 ships the `Announcer`. */
const ALLOW_LIST = new Set([]);

function isAllowed(filename) {
  return ALLOW_LIST.has(filename);
}

function reportLiveRegion(context, node) {
  context.report({
    node,
    messageId: 'liveRegionOutsideAnnouncer',
  });
}

const rule = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Live regions may only be owned by the Announcer (src/starbot).',
      category: 'Best Practices',
      recommended: true,
    },
    fixable: null,
    schema: [],
    messages: {
      liveRegionOutsideAnnouncer:
        'Live regions are owned by the Announcer only. Move aria-live / role="log|status|alert" into src/starbot/Announcer.',
    },
  },

  create(context) {
    const filename = context.filename || '';
    if (!filename.includes('/src/starbot/') || isAllowed(filename)) return {};

    return {
      JSXAttribute(node) {
        const name = node.name;
        if (!name) return;
        if (name.type === 'JSXIdentifier' && LIVE_REGION_ATTRIBUTES.has(name.name)) {
          reportLiveRegion(context, node);
          return;
        }
        if (
          name.type === 'JSXIdentifier' &&
          name.name === 'role' &&
          node.value &&
          node.value.type === 'Literal' &&
          typeof node.value.value === 'string' &&
          ROLE_LOG_VALUES.has(node.value.value)
        ) {
          reportLiveRegion(context, node);
        }
      },
    };
  },
};

module.exports = rule;

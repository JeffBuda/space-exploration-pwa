/**
 * Custom ESLint rule: no-eslint-disable-without-reason
 *
 * Requires an explanatory reason or ticket/ID on eslint-disable comments.
 * Bare `eslint-disable`, `eslint-disable-next-line`, or `eslint-disable-line`
 * without a reason are forbidden.
 *
 * Valid reasons include:
 * - A ticket/issue ID (e.g., "TD-008", "GH-123", "JIRA-456")
 * - A descriptive reason (e.g., "temporary workaround for X", "legacy API")
 * - A specific rule name being disabled with justification
 */

const TICKET_PATTERN = /(?:TD|GH|JIRA|ISSUE|PR|FIXME|TODO|XXX)[-\s]?\d+/i;
const REASON_PATTERN =
  /\b(because|since|reason|workaround|temporary|legacy|deprecated|todo|fixme|xxx|hack|quickfix)\b/i;

function hasValidReason(comment) {
  const text = comment.value.trim();
  // Check for ticket/issue ID
  if (TICKET_PATTERN.test(text)) return true;
  // Check for descriptive reason
  if (REASON_PATTERN.test(text)) return true;
  // Check if it's a rule-specific disable with rule name
  // e.g., "eslint-disable no-unused-vars -- allowed for test setup"
  if (/eslint-disable(-next-line|-line)?\s+[\w-]+/.test(text)) return true;
  return false;
}

/**
 * Custom ESLint rule: no-eslint-disable-without-reason
 *
 * Requires an explanatory reason or ticket/ID on eslint-disable comments.
 * Bare `eslint-disable`, `eslint-disable-next-line`, or `eslint-disable-line`
 * without a reason are forbidden.
 *
 * Valid reasons include:
 * - A ticket/issue ID (e.g., "TD-008", "GH-123", "JIRA-456")
 * - A descriptive reason (e.g., "temporary workaround for X", "legacy API")
 * - A specific rule name being disabled with justification
 */

const TICKET_PATTERN = /(?:TD|GH|JIRA|ISSUE|PR|FIXME|TODO|XXX)[-\s]?\d+/i;
const REASON_PATTERN =
  /\b(because|since|reason|workaround|temporary|legacy|deprecated|todo|fixme|xxx|hack|quickfix)\b/i;

function hasValidReason(comment) {
  const text = comment.value.trim();
  // Check for ticket/issue ID
  if (TICKET_PATTERN.test(text)) return true;
  // Check for descriptive reason
  if (REASON_PATTERN.test(text)) return true;
  // Check if it's a rule-specific disable with rule name
  if (/eslint-disable(-next-line|-line)?\s+[\w-]+/.test(text)) return true;
  return false;
}

const rule = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Require a reason for eslint-disable comments',
      category: 'Best Practices',
      recommended: true,
    },
    fixable: null,
    schema: [],
    messages: {
      missingReason:
        'eslint-disable comment must include a reason (e.g., ticket ID, reason, or rule name).',
    },
  },

  create(context) {
    const sourceCode = context.getSourceCode();
    const comments = sourceCode.getAllComments();

    for (const comment of comments) {
      // Check for eslint-disable comments
      if (comment.type === 'Block' || comment.type === 'Line') {
        const text = comment.value.trim();
        if (text.startsWith('eslint-disable') || text.startsWith('eslint-enable')) {
          // Check if it's a bare disable without reason
          // Allow eslint-enable (re-enabling)
          if (text.startsWith('eslint-enable')) continue;

          // Check if it's eslint-disable with a rule name (which serves as reason)
          // e.g., "eslint-disable no-unused-vars"
          const disableMatch = text.match(/^eslint-disable(-next-line|-line)?\s+([\w-]+)/);
          if (disableMatch && disableMatch[2]) {
            // Has a rule name, that's a reason
            continue;
          }

          // Check for valid reason in the comment
          if (!hasValidReason(comment)) {
            context.report({
              loc: comment.loc,
              messageId: 'missingReason',
            });
          }
        }
      }
    }

    return {};
  },
};

function hasValidReason(comment) {
  const text = comment.value.trim();
  // Check for ticket/issue ID
  if (TICKET_PATTERN.test(text)) return true;
  // Check for descriptive reason
  if (REASON_PATTERN.test(text)) return true;
  // Check if it's a rule-specific disable with rule name
  if (/eslint-disable(-next-line|-line)?\s+[\w-]+/.test(text)) return true;
  return false;
}

const TICKET_PATTERN = /(?:TD|GH|JIRA|ISSUE|PR|FIXME|TODO|XXX)[-\s]?\d+/i;
const REASON_PATTERN =
  /\b(because|since|reason|workaround|temporary|legacy|deprecated|todo|fixme|xxx|hack|quickfix)\b/i;

export default rule;

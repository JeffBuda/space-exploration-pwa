/**
 * Custom ESLint rule: no-raw-html-controls-in-screens
 *
 * Flags raw `<button>`, `<input>`, `<select>`, `<textarea>` JSX elements
 * inside `src/components/screens/**` and `src/components/game/**` so screens
 * compose from `src/components/elements/*` and `src/components/ui/*`.
 */

const FORBIDDEN_ELEMENTS = new Set(['button', 'input', 'select', 'textarea']);

const ALLOWED_PATHS = ['src/components/elements/', 'src/components/ui/'];

function isInScreenOrGameDir(filePath) {
  return filePath.includes('src/components/screens/') || filePath.includes('src/components/game/');
}

function isInAllowedDir(filePath) {
  return ALLOWED_PATHS.some((path) => filePath.includes(path));
}

/**
 * Custom ESLint rule: no-raw-html-controls-in-screens
 *
 * Flags raw `<button>`, `<input>`, `<select>`, `<textarea>` JSX elements
 * inside `src/components/screens/**` and `src/components/game/**` so screens
 * compose from `src/components/elements/*` and `src/components/ui/*`.
 */

const FORBIDDEN_ELEMENTS = new Set(['button', 'input', 'select', 'textarea']);

const ALLOWED_PATHS = ['src/components/elements/', 'src/components/ui/'];

function isInScreenOrGameDir(filePath) {
  return filePath.includes('src/components/screens/') || filePath.includes('src/components/game/');
}

function isInAllowedDir(filePath) {
  return ALLOWED_PATHS.some((path) => filePath.includes(path));
}

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow raw HTML form controls in screen/game components',
      category: 'Best Practices',
      recommended: true,
    },
    fixable: null,
    schema: [],
    messages: {
      forbiddenElement:
        'Raw <{{element}}> element is forbidden in screen/game components. ' +
        'Use the corresponding elemental component from @/components/elements/ or @/components/ui/ instead.',
    },
  },

  create(context) {
    const filePath = context.getFilename();

    // Only apply to screen and game components
    if (!isInScreenOrGameDir(filePath)) {
      return {};
    }

    // Allow in elemental/ui directories
    if (isInAllowedDir(filePath)) {
      return {};
    }

    return {
      JSXOpeningElement(node) {
        const elementName = node.name.name;

        if (FORBIDDEN_ELEMENTS.has(elementName.toLowerCase())) {
          context.report({
            node,
            messageId: 'forbiddenElement',
            data: { element: elementName },
          });
        }
      },
      JSXSelfClosingElement(node) {
        const elementName = node.name.name;

        if (FORBIDDEN_ELEMENTS.has(elementName.toLowerCase())) {
          context.report({
            node,
            messageId: 'forbiddenElement',
            data: { element: elementName },
          });
        }
      },
    };
  },
};

export default rule;

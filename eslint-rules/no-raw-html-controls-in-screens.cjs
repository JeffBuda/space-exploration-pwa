/**
 * Custom ESLint rule: no-raw-html-controls-in-screens
 *
 * Flags raw `<button>`, `<input>`, `<select>`, `<textarea>` JSX elements
 * inside every `src/components/**` folder except `elements/` and `ui/`, and in a game's `ui/` folder, so any feature
 * folder (including a new game's) composes from `src/components/elements/*` and `src/components/ui/*`.
 */

const FORBIDDEN_ELEMENTS = new Set(['button', 'input', 'select', 'textarea']);

const ALLOWED_PATHS = ['src/components/elements/', 'src/components/ui/'];

function isInComponentsDir(filePath) {
  return (
    filePath.includes('src/components/') ||
    /src\/minigames\/(.+\/)?ui\/|src\/minigames\/(host\/|ui\.index)/.test(filePath)
  );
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
    if (!isInComponentsDir(filePath)) {
      return {};
    }

    // Allow in elemental/ui directories
    if (isInAllowedDir(filePath)) {
      return {};
    }

    return {
      JSXOpeningElement(node) {
        // Handle JSXIdentifier (simple elements like <button>) and JSXMemberExpression (like <Foo.Bar>)
        const elementName = node.name.type === 'JSXIdentifier' ? node.name.name : null;
        if (!elementName) return;

        if (FORBIDDEN_ELEMENTS.has(elementName.toLowerCase())) {
          context.report({
            node,
            messageId: 'forbiddenElement',
            data: { element: elementName },
          });
        }
      },
      JSXSelfClosingElement(node) {
        const elementName = node.name.type === 'JSXIdentifier' ? node.name.name : null;
        if (!elementName) return;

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

module.exports = rule;

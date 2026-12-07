/**
 * ESLint rule: no-duplicate-component-names
 *
 * Prevents the same component name being exported from more than one file.
 * Two files exporting `StarMapCanvas`, `RouteTab`, etc. is a duplicate
 * implementation and breaks imports/tree-shaking.
 *
 * Module-level registry persists across every file linted in a single run, so
 * the second file to export an already-taken component name is flagged.
 */

const COMPONENT_NAME_RE = /^[A-Z]/;

// Module-level registry persists across every file linted in this run.
// Maps component name -> [{ filename, node }]
const registry = new Map();

// Returns true when a variable initializer looks like a component definition
// (an arrow/function/class expression). Plain value constants are skipped so
// `export const MAX_ENERGY = 100` does not trigger a false positive.
function isComponentLikeInitializer(init) {
  if (!init || typeof init !== 'object') return false;
  return (
    init.type === 'ArrowFunctionExpression' ||
    init.type === 'FunctionExpression' ||
    init.type === 'ClassExpression'
  );
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Prevent duplicate component names across files',
      recommended: false,
    },
    fixable: null,
    schema: [],
    messages: {
      duplicateComponentName:
        'Duplicate component name "{{name}}" also exported from "{{otherFile}}" — each component should live in exactly one file.',
    },
  },
  create(context) {
    const filename = context.getFilename();

    function register(name, node) {
      if (!registry.has(name)) registry.set(name, []);
      const entries = registry.get(name);
      const already = entries.find((entry) => entry.filename === filename);
      if (!already) entries.push({ filename, node });
      return entries;
    }

    function reportIfDuplicate(name, node) {
      const entries = register(name, node);
      if (entries.some((entry) => entry.filename !== filename)) {
        const other = entries.find((entry) => entry.filename !== filename);
        context.report({
          node,
          messageId: 'duplicateComponentName',
          data: { name, otherFile: other.filename },
        });
      }
    }

    return {
      ExportNamedDeclaration(node) {
        const declaration = node.declaration;
        if (!declaration) return; // skip re-exports: `export { X } from './x'`

        // export function Name(...) {}
        if (declaration.type === 'FunctionDeclaration' && declaration.id) {
          if (COMPONENT_NAME_RE.test(declaration.id.name)) {
            reportIfDuplicate(declaration.id.name, declaration);
          }
          return;
        }

        // export class Name {}
        if (declaration.type === 'ClassDeclaration' && declaration.id) {
          if (COMPONENT_NAME_RE.test(declaration.id.name)) {
            reportIfDuplicate(declaration.id.name, declaration);
          }
          return;
        }

        // export const Name = ... / export let Name = ...
        if (declaration.type === 'VariableDeclaration') {
          for (const declarator of declaration.declarations) {
            if (declarator.id.type === 'Identifier') {
              if (
                COMPONENT_NAME_RE.test(declarator.id.name) &&
                isComponentLikeInitializer(declarator.init)
              ) {
                reportIfDuplicate(declarator.id.name, declarator);
              }
            }
          }
        }
      },
    };
  },
};

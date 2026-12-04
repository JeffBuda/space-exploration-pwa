/**
 * Custom ESLint rule: no-setstate-in-render
 *
 * Detects calls to `useState` setter functions executed directly during
 * component/hook render bodies rather than inside event handlers, callbacks,
 * or hooks.
 *
 * This prevents accidental state updates during render which can cause
 * infinite loops, inconsistent state, and performance issues.
 */

const REACT_HOOKS = new Set([
  'useState',
  'useReducer',
  'useRef',
  'useMemo',
  'useCallback',
  'useEffect',
  'useLayoutEffect',
  'useImperativeHandle',
  'useDebugValue',
  'useDeferredValue',
  'useId',
  'useSyncExternalStore',
  'useInsertionEffect',
]);

function isUseStateSetter(node, scope) {
  // Check if this is a call to a function that was returned from useState
  // We track variables that are destructured from useState calls
  if (node.type !== 'CallExpression') return false;

  const callee = node.callee;
  if (callee.type !== 'Identifier') return false;

  // Check if the callee is a variable that was assigned from useState
  const variable = scope.set.get(callee.name);
  if (!variable) return false;

  for (const ref of variable.references) {
    const init = ref.identifier.parent;
    if (init && init.type === 'VariableDeclarator' && init.init) {
      const initExpr = init.init;
      if (
        initExpr.type === 'CallExpression' &&
        initExpr.callee.type === 'Identifier' &&
        initExpr.callee.name === 'useState'
      ) {
        // Check if this is the setter (second element of destructured array)
        if (
          init.id.type === 'ArrayPattern' &&
          init.id.elements.length >= 2 &&
          init.id.elements[1] &&
          init.id.elements[1].name === callee.name
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function isInsideRenderBody(node, scope) {
  // Check if we're inside a component function body (not inside a nested function)
  let current = node;
  while (current && current !== scope.block) {
    if (
      current.type === 'FunctionDeclaration' ||
      current.type === 'FunctionExpression' ||
      current.type === 'ArrowFunctionExpression'
    ) {
      // If we're inside a nested function, it's not the render body
      if (current !== scope.block) return false;
    }
    current = current.parent;
  }
  return true;
}

function isInsideHandler(node) {
  // Check if we're inside an event handler, callback, useEffect, etc.
  let current = node.parent;
  while (current) {
    if (current.type === 'ArrowFunctionExpression' || current.type === 'FunctionExpression') {
      const parent = current.parent;
      if (parent) {
        // Check if this is an event handler prop (onClick, onChange, etc.)
        if (
          parent.type === 'JSXAttribute' &&
          parent.name &&
          parent.name.name &&
          parent.name.name.startsWith('on')
        ) {
          return true;
        }
        // Check if this is a useEffect/useCallback/etc. callback
        if (
          parent.type === 'CallExpression' &&
          parent.callee.type === 'Identifier' &&
          [
            'useEffect',
            'useLayoutEffect',
            'useCallback',
            'useMemo',
            'useEffectEvent',
            'useInsertionEffect',
          ].includes(parent.callee.name)
        ) {
          return true;
        }
      }
    }
    current = current.parent;
  }
  return false;
}

const REACT_HOOKS = new Set([
  'useState',
  'useReducer',
  'useRef',
  'useMemo',
  'useCallback',
  'useEffect',
  'useLayoutEffect',
  'useImperativeHandle',
  'useDebugValue',
  'useDeferredValue',
  'useId',
  'useSyncExternalStore',
  'useInsertionEffect',
]);

function isUseStateSetter(node, scope) {
  // Check if this is a call to a function that was returned from useState
  // We track variables that are destructured from useState calls
  if (node.type !== 'CallExpression') return false;

  const callee = node.callee;
  if (callee.type !== 'Identifier') return false;

  // Check if the callee is a variable that was assigned from useState
  const variable = scope.set.get(callee.name);
  if (!variable) return false;

  for (const ref of variable.references) {
    const init = ref.identifier.parent;
    if (init && init.type === 'VariableDeclarator' && init.init) {
      const initExpr = init.init;
      if (
        initExpr.type === 'CallExpression' &&
        initExpr.callee.type === 'Identifier' &&
        initExpr.callee.name === 'useState'
      ) {
        // Check if this is the setter (second element of destructured array)
        if (
          init.id.type === 'ArrayPattern' &&
          init.id.elements.length >= 2 &&
          init.id.elements[1] &&
          init.id.elements[1].name === callee.name
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function isInsideRenderBody(node, scope) {
  // Check if we're inside a component function body (not inside a nested function)
  let current = node;
  while (current && current !== scope.block) {
    if (
      current.type === 'FunctionDeclaration' ||
      current.type === 'FunctionExpression' ||
      current.type === 'ArrowFunctionExpression'
    ) {
      // If we're inside a nested function, it's not the render body
      if (current !== scope.block) return false;
    }
    current = current.parent;
  }
  return true;
}

function isInsideHandler(node) {
  // Check if we're inside an event handler, callback, useEffect, etc.
  let current = node.parent;
  while (current) {
    if (current.type === 'ArrowFunctionExpression' || current.type === 'FunctionExpression') {
      const parent = current.parent;
      if (parent) {
        // Check if this is an event handler prop (onClick, onChange, etc.)
        if (
          parent.type === 'JSXAttribute' &&
          parent.name &&
          parent.name.name &&
          parent.name.name.startsWith('on')
        ) {
          return true;
        }
        // Check if this is a useEffect/useCallback/etc. callback
        if (
          parent.type === 'CallExpression' &&
          parent.callee.type === 'Identifier' &&
          [
            'useEffect',
            'useLayoutEffect',
            'useCallback',
            'useMemo',
            'useEffectEvent',
            'useInsertionEffect',
          ].includes(parent.callee.name)
        ) {
          return true;
        }
      }
    }
    current = current.parent;
  }
  return false;
}

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow useState setter calls directly in render body',
      category: 'Best Practices',
      recommended: true,
    },
    fixable: null,
    schema: [],
    messages: {
      setStateInRender:
        'Calling useState setter "{{setterName}}" directly in render body is forbidden. ' +
        'Move it to an event handler, callback, or useEffect.',
    },
  },

  create(context) {
    return {
      CallExpression(node) {
        const scope = context.getScope();
        if (!isUseStateSetter(node, scope)) return;

        // Allow if inside a handler/callback
        if (isInsideHandler(node)) return;

        // Check if we're in the render body (component function body)
        const scopeBlock = scope.block;
        if (scopeBlock && isInsideRenderBody(node, scope)) {
          context.report({
            node,
            messageId: 'setStateInRender',
            data: { setterName: node.callee.name },
          });
        }
      },
    };
  },
};

export default rule;

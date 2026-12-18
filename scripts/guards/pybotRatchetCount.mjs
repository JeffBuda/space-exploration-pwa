import ts from 'typescript';
import { isTestFile } from './shared.mjs';

/** Every counter the ratchet judges, in docs/pybot/QUALITY.md order. */
export const COUNTERS = [
  'useEffect',
  'useLayoutEffect',
  'useInsertionEffect',
  'refCallback',
  'hookNotOnAllowlist',
  'contextOrMemo',
  'throwSite',
  'catchSite',
  'mutableBinding',
  'mutation',
  'moduleLevelState',
];

/** Tests may use `let`, loops and throws (PB-123), so these counters skip test files. */
const PRODUCTION_ONLY = new Set([
  'throwSite',
  'catchSite',
  'mutableBinding',
  'mutation',
  'moduleLevelState',
]);

const EFFECT_HOOKS = new Set(['useEffect', 'useLayoutEffect', 'useInsertionEffect']);
const CONTEXT_OR_MEMO = new Set([
  'createContext',
  'useContext',
  'memo',
  'forwardRef',
  'useImperativeHandle',
  'useMemo',
  'useCallback',
]);
const ALLOWED_HOOKS = new Set(['use', 'useReducer', 'useState', 'useSyncExternalStore', 'useId']);
const OBJECT_REF_FACTORIES = new Set(['useRef', 'createRef']);
const MUTATING_METHODS = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
  'set',
  'add',
  'delete',
  'clear',
]);
const OBJECT_MUTATORS = new Set(['assign', 'defineProperty', 'defineProperties', 'setPrototypeOf']);
const ASSIGNMENT_OPERATORS = new Set([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.PlusEqualsToken,
  ts.SyntaxKind.MinusEqualsToken,
  ts.SyntaxKind.AsteriskEqualsToken,
  ts.SyntaxKind.AsteriskAsteriskEqualsToken,
  ts.SyntaxKind.SlashEqualsToken,
  ts.SyntaxKind.PercentEqualsToken,
  ts.SyntaxKind.LessThanLessThanEqualsToken,
  ts.SyntaxKind.GreaterThanGreaterThanEqualsToken,
  ts.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
  ts.SyntaxKind.AmpersandEqualsToken,
  ts.SyntaxKind.BarEqualsToken,
  ts.SyntaxKind.CaretEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);
const IMMUTABLE_LITERALS = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.NumericLiteral,
  ts.SyntaxKind.BigIntLiteral,
  ts.SyntaxKind.TrueKeyword,
  ts.SyntaxKind.FalseKeyword,
  ts.SyntaxKind.NullKeyword,
]);

const NAMESPACE = Object.freeze({ namespace: true });
const reactValue = (name) => ({ react: name });
const counted = (counter) => (counter === null ? [] : [counter]);
const isReactSpecifier = (node) => ts.isStringLiteral(node) && node.text === 'react';
const isGlobal = (node, name) => ts.isIdentifier(node) && node.text === name;

/** The counter a React export counts toward, or null. Effects, context/memo and other hooks are disjoint. */
export function reactCounter(name) {
  if (EFFECT_HOOKS.has(name)) return name;
  if (CONTEXT_OR_MEMO.has(name)) return 'contextOrMemo';
  if (/^use(?=[A-Z]|$)/.test(name) && !ALLOWED_HOOKS.has(name)) return 'hookNotOnAllowlist';
  return null;
}

const counterOfValue = (value) => (value?.react === undefined ? null : reactCounter(value.react));

const unwrap = (node) =>
  ts.isParenthesizedExpression(node) ||
  ts.isAsExpression(node) ||
  ts.isNonNullExpression(node) ||
  ts.isSatisfiesExpression(node) ||
  ts.isTypeAssertionExpression(node)
    ? unwrap(node.expression)
    : node;

function memberOf(node) {
  if (ts.isPropertyAccessExpression(node)) return { object: node.expression, name: node.name.text };
  if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression)) {
    return { object: node.expression, name: node.argumentExpression.text };
  }
  return null;
}

const isMemberAccess = (node) => {
  const target = unwrap(node);
  return ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target);
};

const isRequireReact = (call) =>
  ts.isIdentifier(call.expression) &&
  call.expression.text === 'require' &&
  call.arguments.length === 1 &&
  isReactSpecifier(call.arguments[0]);

function reactImports(sourceFile) {
  const hooks = new Map();
  const namespaces = new Set();
  for (const statement of sourceFile.statements) {
    const clause =
      ts.isImportDeclaration(statement) && isReactSpecifier(statement.moduleSpecifier)
        ? statement.importClause
        : undefined;
    if (!clause || clause.isTypeOnly) continue;
    if (clause.name) namespaces.add(clause.name.text);
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) namespaces.add(bindings.name.text);
    if (bindings && ts.isNamedImports(bindings)) {
      for (const specifier of bindings.elements) {
        if (!specifier.isTypeOnly) {
          hooks.set(specifier.name.text, (specifier.propertyName ?? specifier.name).text);
        }
      }
    }
  }
  return { hooks, namespaces };
}

function lookup(env, name) {
  if (env.namespaces.has(name)) return NAMESPACE;
  if (env.hooks.has(name)) return reactValue(env.hooks.get(name));
  return env.aliases.get(name) ?? null;
}

/** What an expression denotes: React's namespace object, one React export, or nothing. */
function referenceOf(expression, env) {
  const node = unwrap(expression);
  if (ts.isIdentifier(node)) return lookup(env, node.text);
  if (ts.isCallExpression(node)) return isRequireReact(node) ? NAMESPACE : null;
  const member = memberOf(node);
  return member && referenceOf(member.object, env) === NAMESPACE ? reactValue(member.name) : null;
}

function importedNameOf(element) {
  const key = element.propertyName ?? element.name;
  return ts.isIdentifier(key) || ts.isStringLiteral(key) ? key.text : null;
}

function bindAlias(env, name, value) {
  if (env.aliases.has(name)) return false;
  env.aliases.set(name, value);
  return true;
}

function bindDestructured(element, env) {
  const imported = importedNameOf(element);
  return ts.isIdentifier(element.name) && imported !== null
    ? bindAlias(env, element.name.text, reactValue(imported))
    : false;
}

function bindDeclaration(declaration, env) {
  const value = referenceOf(declaration.initializer, env);
  if (value === null) return false;
  if (ts.isIdentifier(declaration.name)) return bindAlias(env, declaration.name.text, value);
  if (!ts.isObjectBindingPattern(declaration.name) || value !== NAMESPACE) return false;
  return declaration.name.elements.map((element) => bindDestructured(element, env)).some(Boolean);
}

/** Variables that hold React or its namespace are aliases, so their later uses count too. */
function bindAliases(sourceFile, env) {
  const declarations = [];
  const collect = (node) => {
    if (ts.isVariableDeclaration(node) && node.initializer) declarations.push(node);
    ts.forEachChild(node, collect);
  };
  collect(sourceFile);
  let grew = true;
  while (grew) {
    grew = declarations.map((declaration) => bindDeclaration(declaration, env)).some(Boolean);
  }
}

/** A name in a declaration or property slot, not a use of the value it names. */
function isNameOnly(identifier) {
  const parent = identifier.parent;
  if (ts.isShorthandPropertyAssignment(parent) || ts.isExportSpecifier(parent)) return false;
  if (ts.isPropertyAccessExpression(parent)) return parent.name === identifier;
  if (ts.isQualifiedName(parent)) return true;
  return parent.name === identifier || parent.propertyName === identifier || ts.isTypeNode(parent);
}

function referenceCounters(node, env) {
  if (ts.isIdentifier(node)) {
    return isNameOnly(node) ? [] : counted(counterOfValue(referenceOf(node, env)));
  }
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    return counted(counterOfValue(referenceOf(node, env)));
  }
  return [];
}

/** `const { useEffect } = React` takes the hook out of React, which counts like a reference. */
function destructuringCounters(node, env) {
  if (!ts.isBindingElement(node) || !ts.isObjectBindingPattern(node.parent)) return [];
  const declaration = node.parent.parent;
  if (!ts.isVariableDeclaration(declaration) || !declaration.initializer) return [];
  if (referenceOf(declaration.initializer, env) !== NAMESPACE) return [];
  const imported = importedNameOf(node);
  return counted(imported === null ? null : reactCounter(imported));
}

/** Every JSX ref is a ref callback unless it is a fresh useRef or createRef object. */
function refCounters(node, env) {
  if (!ts.isJsxAttribute(node) || !ts.isIdentifier(node.name) || node.name.text !== 'ref') {
    return [];
  }
  const value = node.initializer;
  if (!value || !ts.isJsxExpression(value) || !value.expression) return [];
  return isObjectRef(value.expression, env) ? [] : ['refCallback'];
}

function isObjectRef(expression, env) {
  const node = unwrap(expression);
  if (!ts.isCallExpression(node)) return false;
  const value = referenceOf(node.expression, env);
  return value?.react !== undefined && OBJECT_REF_FACTORIES.has(value.react);
}

const targetCounter = (target) => (isMemberAccess(target) ? 'mutation' : 'mutableBinding');

const isIncrementOrDecrement = (node) =>
  (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
  (node.operator === ts.SyntaxKind.PlusPlusToken ||
    node.operator === ts.SyntaxKind.MinusMinusToken);

function callCounters(node) {
  const callee = memberOf(unwrap(node.expression));
  if (!callee) return [];
  if (MUTATING_METHODS.has(callee.name)) return ['mutation'];
  const [target] = node.arguments;
  const mutatesExisting =
    isGlobal(callee.object, 'Object') &&
    OBJECT_MUTATORS.has(callee.name) &&
    !(target && ts.isObjectLiteralExpression(unwrap(target)));
  return mutatesExisting ? ['mutation'] : [];
}

function isFrozenOrPrimitive(expression) {
  const node = unwrap(expression);
  if (IMMUTABLE_LITERALS.has(node.kind) || ts.isArrowFunction(node)) return true;
  if (ts.isFunctionExpression(node)) return true;
  const callee = ts.isCallExpression(node) ? memberOf(unwrap(node.expression)) : null;
  return callee !== null && callee.name === 'freeze' && isGlobal(callee.object, 'Object');
}

function moduleStateCounters(list) {
  const immutable = (declaration) =>
    (list.flags & ts.NodeFlags.Const) !== 0 &&
    declaration.initializer !== undefined &&
    isFrozenOrPrimitive(declaration.initializer);
  return list.declarations
    .filter((declaration) => !immutable(declaration))
    .map(() => 'moduleLevelState');
}

function stateCounters(node) {
  if (ts.isThrowStatement(node)) return ['throwSite'];
  if (ts.isTryStatement(node)) return ['catchSite'];
  if (ts.isVariableDeclarationList(node)) {
    return node.flags & ts.NodeFlags.Const ? [] : node.declarations.map(() => 'mutableBinding');
  }
  if (ts.isBinaryExpression(node) && ASSIGNMENT_OPERATORS.has(node.operatorToken.kind)) {
    return [targetCounter(node.left)];
  }
  if (isIncrementOrDecrement(node)) return [targetCounter(node.operand)];
  if (ts.isDeleteExpression(node)) return isMemberAccess(node.expression) ? ['mutation'] : [];
  if (ts.isCallExpression(node)) return callCounters(node);
  if (ts.isVariableStatement(node) && ts.isSourceFile(node.parent)) {
    return moduleStateCounters(node.declarationList);
  }
  return [];
}

function countersOf(node, env, isTest) {
  const counters = [
    ...referenceCounters(node, env),
    ...destructuringCounters(node, env),
    ...refCounters(node, env),
    ...stateCounters(node),
  ];
  return isTest ? counters.filter((counter) => !PRODUCTION_ONLY.has(counter)) : counters;
}

const scriptKindOf = (file) => (file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** Every counted construct in one file, by TypeScript AST, with its 1-based line. */
export function pybotHits(file, text) {
  const sourceFile = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKindOf(file)
  );
  const env = { ...reactImports(sourceFile), aliases: new Map() };
  bindAliases(sourceFile, env);
  const isTest = isTestFile(file);
  const hits = [];
  const visit = (node) => {
    const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
    for (const counter of countersOf(node, env, isTest)) hits.push({ counter, line });
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return hits;
}

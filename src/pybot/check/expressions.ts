import { childrenOf } from '../ast/children';
import type { CallNode, Expression, Literal, PyNode } from '../ast/nodes';
import { checkLambda, checkListComp } from './comprehensions';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { isImportable, membersOf } from './names';
import { BINARY_SYMBOLS, UNARY_SYMBOLS, isBinaryV1, isUnaryV1 } from './operators';
import { checkLoad, isBound } from './resolve';
import { unsupportedDiagnostic } from './unsupported';

const EXPRESSION_KINDS: readonly string[] = Object.freeze([
  'Name',
  'Constant',
  'BinOp',
  'UnaryOp',
  'BoolOp',
  'Compare',
  'IfExp',
  'Lambda',
  'ListComp',
  'Call',
  'Attribute',
  'Subscript',
  'Tuple',
  'List',
  'Dict',
  'Unsupported',
  'Invalid',
]);

export function isExpression(node: PyNode): node is Expression {
  return EXPRESSION_KINDS.includes(node.kind);
}

type Refusal = (node: Expression) => readonly Diagnostic[] | undefined;
type Fault = (node: Expression, context: Context) => readonly Diagnostic[];

/** A refused node is reported once, and its operands are not checked, so one refusal stands for the construct. */
const REFUSALS: readonly Refusal[] = Object.freeze<readonly Refusal[]>([
  refuseUnsupported,
  refuseInvalid,
  refuseTernary,
  refuseBinaryOperator,
  refuseUnaryOperator,
]);

/** Problems at an allowed node: names, module members, builtin arity, None comparisons and dict keys. */
const FAULTS: readonly Fault[] = Object.freeze<readonly Fault[]>([
  faultUnboundName,
  faultModuleMember,
  faultRoundArity,
  faultDuplicateKeyword,
  faultIdentityCompare,
  faultDictKey,
]);

/**
 * Where an expression sits. A one-time iterator (zip, enumerate, reversed) is allowed only where it is used at once:
 * as the iterable of a for loop, or directly as an argument of a builtin that reads its items once (LANGUAGE.md 5).
 */
export type Use = 'consumed' | 'kept';

/** Builtins that read each item of their arguments once, so a one-time iterator may be passed to them directly. */
const CONSUMERS: readonly string[] = Object.freeze([
  'list',
  'tuple',
  'dict',
  'sorted',
  'sum',
  'min',
  'max',
  'any',
  'all',
  'zip',
  'enumerate',
  'reversed',
]);

/** The builtins that give a one-time iterator. */
const ONE_TIME: readonly string[] = Object.freeze(['zip', 'enumerate', 'reversed']);

/** Every diagnostic inside one expression, in no particular order. The caller sorts by position. */
export function checkExpression(
  node: Expression,
  context: Context,
  use: Use = 'kept'
): readonly Diagnostic[] {
  const refusal = REFUSALS.reduce<readonly Diagnostic[] | undefined>(
    (found, rule) => found ?? rule(node),
    undefined
  );
  if (refusal !== undefined) {
    return refusal;
  }
  if (node.kind === 'Lambda') {
    return checkLambda(node, context, checkExpression);
  }
  if (node.kind === 'ListComp') {
    return checkListComp(node, context, checkExpression);
  }
  const faults = [
    ...FAULTS.flatMap((rule) => rule(node, context)),
    ...oneTimeFault(node, use, context),
  ];
  const keywordValues = node.kind === 'Call' ? node.keywords.map((kw) => kw.value) : [];
  const operands = [...childrenOf(node).filter(isExpression), ...keywordValues];
  return [
    ...faults,
    ...operands.flatMap((operand) =>
      checkExpression(operand, context, useOf(node, operand, context))
    ),
  ];
}

/** The use an operand of `parent` has: a direct argument of a consuming builtin is consumed, anything else is kept. */
function useOf(parent: Expression, operand: Expression, context: Context): Use {
  const isConsumer =
    parent.kind === 'Call' &&
    parent.func.kind === 'Name' &&
    CONSUMERS.includes(parent.func.id) &&
    !isBound(parent.func.id, context);
  return isConsumer && parent.args.includes(operand) ? 'consumed' : 'kept';
}

/** A call of zip, enumerate or reversed whose iterator is kept: a second read of it would differ from CPython. */
function oneTimeFault(node: Expression, use: Use, context: Context): readonly Diagnostic[] {
  if (node.kind !== 'Call' || node.func.kind !== 'Name' || use === 'consumed') {
    return [];
  }
  const name = node.func.id;
  return ONE_TIME.includes(name) && !isBound(name, context)
    ? [diagnostic('iterator.kept', node.span, name)]
    : [];
}

function refuseUnsupported(node: Expression): readonly Diagnostic[] | undefined {
  return node.kind === 'Unsupported'
    ? [unsupportedDiagnostic(node.construct, node.span)]
    : undefined;
}

function refuseInvalid(node: Expression): readonly Diagnostic[] | undefined {
  return node.kind === 'Invalid' ? [diagnostic(node.code, node.span)] : undefined;
}

function refuseTernary(node: Expression): readonly Diagnostic[] | undefined {
  return node.kind === 'IfExp' ? [diagnostic('unsupported.ternary', node.span)] : undefined;
}

function refuseBinaryOperator(node: Expression): readonly Diagnostic[] | undefined {
  return node.kind === 'BinOp' && !isBinaryV1(node.op)
    ? [diagnostic('unsupported.operator', node.span, BINARY_SYMBOLS[node.op])]
    : undefined;
}

function refuseUnaryOperator(node: Expression): readonly Diagnostic[] | undefined {
  return node.kind === 'UnaryOp' && !isUnaryV1(node.op)
    ? [diagnostic('unsupported.operator', node.span, UNARY_SYMBOLS[node.op])]
    : undefined;
}

function faultUnboundName(node: Expression, context: Context): readonly Diagnostic[] {
  return node.kind === 'Name' ? checkLoad(node.id, node.span, context) : [];
}

/** Resolves `math`, `sensors`, or `pybot.sensors` to its canonical module name, or undefined if not a module. */
function resolveModuleExpr(node: Expression, context: Context): string | undefined {
  if (node.kind === 'Name') {
    return context.locals?.has(node.id) === true ? undefined : context.names.modules.get(node.id);
  }
  if (node.kind === 'Attribute') {
    const parent = resolveModuleExpr(node.value, context);
    if (parent === undefined) {
      return undefined;
    }
    const sub = `${parent}.${node.attr}`;
    return isImportable(sub) ? sub : undefined;
  }
  return undefined;
}

/** A member read through a whitelisted module or submodule name must be one of its v1 members. */
function faultModuleMember(node: Expression, context: Context): readonly Diagnostic[] {
  if (node.kind !== 'Attribute') {
    return [];
  }
  const moduleName = resolveModuleExpr(node.value, context);
  if (moduleName === undefined) {
    return [];
  }
  return membersOf(moduleName).includes(node.attr)
    ? []
    : [diagnostic('import.member', node.span, node.attr, moduleName)];
}

function faultRoundArity(node: Expression, context: Context): readonly Diagnostic[] {
  if (node.kind !== 'Call' || node.func.kind !== 'Name') {
    return [];
  }
  const isBuiltinRound = node.func.id === 'round' && !isBound('round', context);
  return isBuiltinRound && (node.args.length !== 1 || node.keywords.length > 0)
    ? [diagnostic('call.round_arity', node.span)]
    : [];
}

function faultDuplicateKeyword(node: Expression): readonly Diagnostic[] {
  if (node.kind !== 'Call' || node.keywords.length <= 1) {
    return [];
  }
  return duplicateKeywordDiagnostics(node);
}

function duplicateKeywordDiagnostics(node: CallNode): readonly Diagnostic[] {
  return node.keywords.flatMap((keyword, index): readonly Diagnostic[] => {
    const first = node.keywords.findIndex((other) => other.arg === keyword.arg);
    return first === index ? [] : [diagnostic('call.duplicate_keyword', keyword.span, keyword.arg)];
  });
}

/** `is` and `is not` are only for None (PB-137): one side of each pair must be the None literal. */
function faultIdentityCompare(node: Expression): readonly Diagnostic[] {
  if (node.kind !== 'Compare') {
    return [];
  }
  const operands = [node.left, ...node.comparators];
  const refused = node.ops.some(
    (op, index) => isIdentity(op) && !isNone(operands[index]) && !isNone(operands[index + 1])
  );
  return refused ? [diagnostic('compare.is_not_none', node.span)] : [];
}

/** Dict keys must be str or int in PyBot (PB-136); a literal key of another type is refused where it is written. */
function faultDictKey(node: Expression): readonly Diagnostic[] {
  if (node.kind !== 'Dict') {
    return [];
  }
  return node.keys.flatMap((key): readonly Diagnostic[] => {
    const label = unhashableKeyLabel(key);
    return label === undefined ? [] : [diagnostic('dict.key_type', key.span, label)];
  });
}

function unhashableKeyLabel(key: Expression): string | undefined {
  if (key.kind === 'Constant') {
    return constantKeyLabel(key.literal);
  }
  if (key.kind === 'Tuple') {
    return 'a tuple';
  }
  if (key.kind === 'List') {
    return 'a list';
  }
  return key.kind === 'Dict' ? 'a dict' : undefined;
}

function constantKeyLabel(literal: Literal): string | undefined {
  switch (literal.type) {
    case 'None':
      return 'None';
    case 'bool':
      return 'a bool';
    case 'float':
      return 'a float';
    case 'int':
    case 'str':
      return undefined;
  }
}

function isIdentity(op: string): boolean {
  return op === 'Is' || op === 'IsNot';
}

function isNone(expression: Expression): boolean {
  return expression.kind === 'Constant' && expression.literal.type === 'None';
}

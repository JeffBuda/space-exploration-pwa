import { childrenOf } from '../ast/children';
import type { Expression, Literal, PyNode } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { membersOf } from './names';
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
  faultIdentityCompare,
  faultDictKey,
]);

/** Every diagnostic inside one expression, in no particular order. The caller sorts by position. */
export function checkExpression(node: Expression, context: Context): readonly Diagnostic[] {
  const refusal = REFUSALS.reduce<readonly Diagnostic[] | undefined>(
    (found, rule) => found ?? rule(node),
    undefined
  );
  if (refusal !== undefined) {
    return refusal;
  }
  const faults = FAULTS.flatMap((rule) => rule(node, context));
  const operands = childrenOf(node).filter(isExpression);
  return [...faults, ...operands.flatMap((operand) => checkExpression(operand, context))];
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

/** A member read through a whitelisted module name must be one of its v1 members (PB-138). */
function faultModuleMember(node: Expression, context: Context): readonly Diagnostic[] {
  if (node.kind !== 'Attribute' || node.value.kind !== 'Name') {
    return [];
  }
  const moduleName = node.value.id;
  const isModule =
    context.names.modules.has(moduleName) && context.locals?.has(moduleName) !== true;
  return isModule && !membersOf(moduleName).includes(node.attr)
    ? [diagnostic('import.member', node.span, node.attr, moduleName)]
    : [];
}

function faultRoundArity(node: Expression, context: Context): readonly Diagnostic[] {
  if (node.kind !== 'Call' || node.func.kind !== 'Name') {
    return [];
  }
  const isBuiltinRound = node.func.id === 'round' && !isBound('round', context);
  return isBuiltinRound && node.args.length !== 1
    ? [diagnostic('call.round_arity', node.span)]
    : [];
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

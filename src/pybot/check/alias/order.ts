import { childrenOf } from '../../ast/children';
import type { CallNode, Expression, Statement } from '../../ast/nodes';
import { isExpression } from '../expressions';
import { chainOf, ownExpressions, rootName, subexpressions } from './exprs';

/**
 * True when `node` holds a reference to the object behind `root` until its parent has used it: the name itself, a
 * `a or b` that may give it back, or a method receiver such as `root.items`, whose call runs after its arguments.
 */
function holdsReference(node: Expression, root: string): boolean {
  if (node.kind === 'Name') {
    return node.id === root;
  }
  if (node.kind === 'BoolOp') {
    return node.values.some((value) => holdsReference(value, root));
  }
  return node.kind === 'Attribute' && rootName(chainOf(node.value)) === root;
}

function containsCall(node: Expression, call: CallNode): boolean {
  return subexpressions(node).includes(call);
}

/** A node whose operand holds the reference while a later operand makes the change. */
function holdsAcross(parent: Expression, root: string, call: CallNode): boolean {
  const kwValues = parent.kind === 'Call' ? parent.keywords.map((kw) => kw.value) : [];
  const operands = [...childrenOf(parent).filter(isExpression), ...kwValues];
  return operands.some(
    (operand, index) =>
      holdsReference(operand, root) &&
      operands.slice(index + 1).some((later) => containsCall(later, call))
  );
}

/** `xs[i] += xs.pop()` reads the item's place first, then runs the right side, then stores. */
function augmentHolds(statement: Statement, root: string, call: CallNode): boolean {
  return (
    statement.kind === 'AugAssign' &&
    rootName(chainOf(statement.target)) === root &&
    containsCall(statement.value, call)
  );
}

/**
 * Python reads `xs + [xs.pop()]` as the list first and changes it second, so it adds the changed list; PyBot has
 * already taken its copy. A change is refused when an earlier part of the same statement still holds the object.
 */
export function holdsReferenceAcross(statement: Statement, call: CallNode, root: string): boolean {
  return (
    augmentHolds(statement, root, call) ||
    ownExpressions(statement)
      .flatMap(subexpressions)
      .some((parent) => holdsAcross(parent, root, call))
  );
}

import type { Expression, FunctionDefNode, Span, Statement } from '../../ast/nodes';
import type { Binding, BindingSource, Kind } from './model';
import { nestedBodies } from './exprs';

function binding(
  name: string,
  source: BindingSource,
  value: Expression | undefined,
  span: Span
): Binding {
  return { name, source, value, fixedKind: undefined, grouped: false, span };
}

function parameterBindings(definition: FunctionDefNode): readonly Binding[] {
  return definition.params.map((param): Binding => ({
    ...binding(param.name, 'param', undefined, param.span),
    fixedKind: 'other',
  }));
}

function isRangeCall(iter: Expression): boolean {
  return iter.kind === 'Call' && iter.func.kind === 'Name' && iter.func.id === 'range';
}

/** A name a for loop binds: an index over `range` is a number, any other item could be a list or dict. */
function loopKind(target: Expression, iter: Expression): Kind {
  return target.kind === 'Name' && isRangeCall(iter) ? 'numeric' : 'other';
}

function displayParts(value: Expression | undefined): readonly Expression[] | undefined {
  return value?.kind === 'Tuple' || value?.kind === 'List' ? value.elts : undefined;
}

/** The value one element of an unpacking target is paired with: only a display of the same size pairs them. */
function pairedValue(
  parts: readonly Expression[] | undefined,
  size: number,
  grouped: boolean,
  index: number
): Expression | undefined {
  return parts?.length === size && !grouped ? parts[index] : undefined;
}

function unpackBindings(
  elements: readonly Expression[],
  value: Expression | undefined,
  grouped: boolean
): readonly Binding[] {
  const parts = displayParts(value);
  return elements.flatMap((element, index) =>
    targetBindings(element, pairedValue(parts, elements.length, grouped, index), grouped)
  );
}

function targetBindings(
  target: Expression,
  value: Expression | undefined,
  grouped: boolean
): readonly Binding[] {
  if (target.kind === 'Name') {
    return [
      {
        ...binding(target.id, value === undefined ? 'unpack' : 'assign', value, target.span),
        grouped,
      },
    ];
  }
  return target.kind === 'Tuple' || target.kind === 'List'
    ? unpackBindings(target.elts, value, grouped)
    : [];
}

function assignBindings(targets: readonly Expression[], value: Expression): readonly Binding[] {
  return targets.flatMap((target) => targetBindings(target, value, targets.length > 1));
}

function loopBindings(target: Expression, iter: Expression): readonly Binding[] {
  return targetBindings(target, undefined, false).map((item): Binding => ({
    ...item,
    source: 'loop',
    value: iter,
    fixedKind: loopKind(target, iter),
  }));
}

function statementBindings(statement: Statement): readonly Binding[] {
  if (statement.kind === 'Assign') {
    return assignBindings(statement.targets, statement.value);
  }
  return statement.kind === 'For' ? loopBindings(statement.target, statement.iter) : [];
}

function bodyBindings(statements: readonly Statement[]): readonly Binding[] {
  return statements.flatMap((statement): readonly Binding[] => [
    ...statementBindings(statement),
    ...bodyBindings(nestedBodies(statement)),
  ]);
}

/** Every place a def gives one of its names a value: its parameters, assignments and for loops. */
export function defBindings(definition: FunctionDefNode): readonly Binding[] {
  return [...parameterBindings(definition), ...bodyBindings(definition.body)];
}

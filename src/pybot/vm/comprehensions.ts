import type { ComprehensionNode, Expression, LambdaNode, ListCompNode, Span } from '../ast/nodes';
import { freeLoadedNames, targetNames } from '../check/scope';
import { PYBOT_LIMITS } from '../limits';
import { evalDefaults } from './arguments';
import { errorAt } from './errors';
import { iterate } from './iteration';
import { allocate, spend } from './meter';
import { rangeItemAt, rangeLength } from './rangeMath';
import { done, failure, type Step, type VmState } from './state';
import { assignTarget } from './targets';
import { intValue, listValue, truthy, type Value } from './values';

const COMP_SLOTS: readonly null[] = Object.freeze(
  Array.from({ length: PYBOT_LIMITS.instructions + 1 }, () => null)
);

function captureEnclosing(
  state: VmState,
  node: LambdaNode,
  enclosing: ReadonlySet<string>
): Step<ReadonlyMap<string, Value>> {
  const paramSet = new Set(node.params.map((param) => param.name));
  const capturedNames = [...new Set(freeLoadedNames(node.body, paramSet))].filter((name) =>
    enclosing.has(name)
  );
  return capturedNames.reduce<Step<ReadonlyMap<string, Value>>>(
    (acc, name) => {
      if (!acc.ok) {
        return acc;
      }
      const found = acc.state.scope.values.get(name);
      if (found === undefined) {
        return failure(
          acc.state,
          errorAt(
            'UnboundLocalError',
            `cannot access local variable '${name}' where it is not associated with a value`,
            node.span
          )
        );
      }
      return done(acc.state, new Map([...acc.value, [name, found]]));
    },
    done(state, new Map())
  );
}

/**
 * Evaluates a `lambda` expression: evaluates its parameter defaults immediately and captures a read-only
 * snapshot of any enclosing local variables referenced in its body.
 */
export function evalLambda(state: VmState, node: LambdaNode): Step<Value> {
  const defaults = evalDefaults(state, node.params);
  if (!defaults.ok) {
    return defaults;
  }
  const enclosing = defaults.state.scope.locals;
  if (enclosing === null) {
    return done(defaults.state, {
      type: 'lambda',
      node,
      defaults: defaults.value,
      closure: new Map(),
    });
  }
  const captured = captureEnclosing(defaults.state, node, enclosing);
  return captured.ok
    ? done(captured.state, {
        type: 'lambda',
        node,
        defaults: defaults.value,
        closure: captured.value,
      })
    : captured;
}

interface SavedBindings {
  readonly locals: ReadonlySet<string> | null;
  readonly savedValues: ReadonlyMap<string, Value | undefined>;
}

function enterCompScope(
  state: VmState,
  targetSet: ReadonlySet<string>
): readonly [VmState, SavedBindings] {
  const savedValues = new Map<string, Value | undefined>(
    [...targetSet].map((name) => [name, state.scope.values.get(name)] as const)
  );
  const locals =
    state.scope.locals === null
      ? new Set(targetSet)
      : new Set([...state.scope.locals, ...targetSet]);
  return [
    { ...state, scope: { ...state.scope, locals } },
    { locals: state.scope.locals, savedValues },
  ];
}

function restoreCompScope(state: VmState, saved: SavedBindings): VmState {
  const restoredValues = [...saved.savedValues.entries()].reduce<ReadonlyMap<string, Value>>(
    (map, entry: readonly [string, Value | undefined]): ReadonlyMap<string, Value> => {
      const [name, previous] = entry;
      const without = [...map].filter(([key]: readonly [string, Value]) => key !== name);
      return previous === undefined ? new Map(without) : new Map([...without, [name, previous]]);
    },
    state.scope.values
  );
  const scope = { ...state.scope, values: restoredValues, locals: saved.locals };
  return saved.locals === null ? { ...state, scope, module: restoredValues } : { ...state, scope };
}

function evalFilters(state: VmState, ifs: readonly Expression[]): Step<boolean> {
  return ifs.reduce<Step<boolean>>(
    (acc, cond) => {
      if (!acc.ok || !acc.value) {
        return acc;
      }
      const tested = acc.state.evaluate(acc.state, cond);
      return tested.ok ? done(tested.state, truthy(tested.value)) : tested;
    },
    done(state, true)
  );
}

function pushElement(
  state: VmState,
  elt: Expression,
  items: readonly Value[],
  span: Span
): Step<readonly Value[]> {
  const evaluated = state.evaluate(state, elt);
  if (!evaluated.ok) {
    return evaluated;
  }
  if (items.length + 1 > PYBOT_LIMITS.maxItems) {
    return failure(
      evaluated.state,
      errorAt(
        'AllocationLimit',
        `list comprehension exceeded the limit of ${PYBOT_LIMITS.maxItems} items`,
        span
      )
    );
  }
  return done(evaluated.state, [...items, evaluated.value]);
}

interface ClauseRun {
  readonly node: ListCompNode;
  readonly index: number;
}

function runClauseItem(
  state: VmState,
  run: ClauseRun,
  item: Value,
  accItems: readonly Value[]
): Step<readonly Value[]> {
  const clause = run.node.generators[run.index];
  const charged = spend(state, clause.span, 1, 'comprehension item');
  if (!charged.ok) {
    return charged;
  }
  const bound = assignTarget(charged.state, clause.target, item);
  if (!bound.ok) {
    return bound;
  }
  const kept = evalFilters(bound.state, clause.ifs);
  if (!kept.ok || !kept.value) {
    return kept.ok ? done(kept.state, accItems) : kept;
  }
  if (run.index + 1 === run.node.generators.length) {
    return pushElement(kept.state, run.node.elt, accItems, run.node.span);
  }
  return runClause(kept.state, { node: run.node, index: run.index + 1 }, accItems);
}

function iterateRangeClause(
  state: VmState,
  run: ClauseRun,
  range: Extract<Value, { readonly type: 'range' }>,
  accItems: readonly Value[]
): Step<readonly Value[]> {
  const count = Math.min(rangeLength(range), COMP_SLOTS.length);
  return Array.from({ length: count }, (_, index) => index).reduce<Step<readonly Value[]>>(
    (acc, index) =>
      acc.ok ? runClauseItem(acc.state, run, intValue(rangeItemAt(range, index)), acc.value) : acc,
    done(state, accItems)
  );
}

function runIterableClause(
  state: VmState,
  run: ClauseRun,
  iterable: Value,
  accItems: readonly Value[]
): Step<readonly Value[]> {
  if (iterable.type === 'range') {
    return iterateRangeClause(state, run, iterable, accItems);
  }
  const clause: ComprehensionNode = run.node.generators[run.index];
  const items = iterate(iterable, clause.span);
  if (!items.ok) {
    return failure(state, items.error);
  }
  return items.value.reduce<Step<readonly Value[]>>(
    (acc, item) => (acc.ok ? runClauseItem(acc.state, run, item, acc.value) : acc),
    done(state, accItems)
  );
}

function runClause(
  state: VmState,
  run: ClauseRun,
  accItems: readonly Value[]
): Step<readonly Value[]> {
  const clause = run.node.generators[run.index];
  const evaluated = state.evaluate(state, clause.iter);
  if (!evaluated.ok) {
    return evaluated;
  }
  return runIterableClause(evaluated.state, run, evaluated.value, accItems);
}

/**
 * Evaluates a Python list comprehension `[elt for target in iter if cond ...]`.
 * The outermost iterable is evaluated in the enclosing scope, comprehension target variables do not
 * leak out of the comprehension, and `range` iterables run lazily within the VM budgets.
 */
export function evalListComp(state: VmState, node: ListCompNode): Step<Value> {
  const allocated = allocate(state, node.span);
  if (!allocated.ok) {
    return allocated;
  }
  const outerIter = allocated.state.evaluate(allocated.state, node.generators[0].iter);
  if (!outerIter.ok) {
    return outerIter;
  }
  const targetSet = new Set(node.generators.flatMap((clause) => targetNames(clause.target)));
  const [entered, saved] = enterCompScope(outerIter.state, targetSet);
  const built = runIterableClause(entered, { node, index: 0 }, outerIter.value, []);
  if (!built.ok) {
    return built;
  }
  return done(restoreCompScope(built.state, saved), listValue(built.value));
}

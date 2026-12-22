import { childrenOf } from '../ast/children';
import type {
  AliasNode,
  Expression,
  FunctionDefNode,
  ImportFromNode,
  PyNode,
  Span,
  Statement,
} from '../ast/nodes';
import { sortedBy } from './order';

/** One local assignment site inside a def or comprehension, used to verify read-only lambda captures. */
export interface LocalAssignment {
  readonly span: Span;
  readonly inLoop: boolean;
}

/**
 * The names of one def, as CPython's symtable classifies them (LANGUAGE.md section 4): a name bound anywhere in the
 * def is local for the whole def, a name only read is global. `params` keeps declaration order; `locals` and
 * `globals` are sorted, as the scope golden is.
 */
export interface FunctionScope {
  readonly name: string;
  readonly params: readonly string[];
  readonly locals: readonly string[];
  readonly globals: readonly string[];
}

/** The names a statement list binds, looking into nested blocks but not into the bodies of nested defs. */
export function boundNames(statements: readonly Statement[]): readonly string[] {
  return statements.flatMap((statement): readonly string[] => [
    ...bindingsOf(statement),
    ...boundNames(nestedStatements(statement)),
  ]);
}

interface CompScanState {
  readonly bound: ReadonlySet<string>;
  readonly names: readonly string[];
}

/** Free names read inside `node`, excluding names bound by inner lambdas or list comprehensions. */
export function freeLoadedNames(
  node: PyNode,
  bound: ReadonlySet<string> = new Set()
): readonly string[] {
  if (node.kind === 'Name') {
    return node.ctx === 'Load' && !bound.has(node.id) ? [node.id] : [];
  }
  if (node.kind === 'Lambda') {
    const defaultReads = node.params.flatMap((param) =>
      param.default === null ? [] : freeLoadedNames(param.default, bound)
    );
    const innerBound = new Set([...bound, ...node.params.map((param) => param.name)]);
    return [...defaultReads, ...freeLoadedNames(node.body, innerBound)];
  }
  if (node.kind === 'ListComp') {
    const initial: CompScanState = { bound, names: [] };
    const after = node.generators.reduce<CompScanState>((acc, clause): CompScanState => {
      const iterReads = freeLoadedNames(clause.iter, acc.bound);
      const nextBound = new Set([...acc.bound, ...targetNames(clause.target)]);
      const ifReads = clause.ifs.flatMap((cond) => freeLoadedNames(cond, nextBound));
      return { bound: nextBound, names: [...acc.names, ...iterReads, ...ifReads] };
    }, initial);
    return [...after.names, ...freeLoadedNames(node.elt, after.bound)];
  }
  return childrenOf(node).flatMap((child) => freeLoadedNames(child, bound));
}

/** Every name a statement list reads, excluding names bound by inner lambdas or list comprehensions. */
export function loadedNames(statements: readonly Statement[]): readonly string[] {
  return statements.flatMap((statement) => freeLoadedNames(statement));
}

interface AssignmentEntry {
  readonly name: string;
  readonly assignment: LocalAssignment;
}

function targetEntries(target: Expression, inLoop: boolean): readonly AssignmentEntry[] {
  if (target.kind === 'Name') {
    return [{ name: target.id, assignment: { span: target.span, inLoop } }];
  }
  if (target.kind === 'Tuple' || target.kind === 'List') {
    return target.elts.flatMap((element) => targetEntries(element, inLoop));
  }
  return [];
}

function statementAssignments(statement: Statement, inLoop: boolean): readonly AssignmentEntry[] {
  if (statement.kind === 'Assign') {
    return statement.targets.flatMap((target) => targetEntries(target, inLoop));
  }
  if (statement.kind === 'AugAssign') {
    return targetEntries(statement.target, inLoop);
  }
  if (statement.kind === 'For') {
    return [
      ...targetEntries(statement.target, true),
      ...collectAssignments(statement.body, true),
      ...collectAssignments(statement.orelse, inLoop),
    ];
  }
  if (statement.kind === 'While') {
    return [
      ...collectAssignments(statement.body, true),
      ...collectAssignments(statement.orelse, inLoop),
    ];
  }
  if (statement.kind === 'If') {
    return [
      ...collectAssignments(statement.body, inLoop),
      ...collectAssignments(statement.orelse, inLoop),
    ];
  }
  return [];
}

function collectAssignments(
  statements: readonly Statement[],
  inLoop: boolean
): readonly AssignmentEntry[] {
  return statements.flatMap((statement) => statementAssignments(statement, inLoop));
}

/** Records every local assignment site in a def body, noting whether it occurs inside a loop. */
export function localAssignmentMap(
  statements: readonly Statement[]
): ReadonlyMap<string, readonly LocalAssignment[]> {
  return collectAssignments(statements, false).reduce<
    ReadonlyMap<string, readonly LocalAssignment[]>
  >((map, entry): ReadonlyMap<string, readonly LocalAssignment[]> => {
    const prev = map.get(entry.name) ?? [];
    return new Map([...map, [entry.name, [...prev, entry.assignment]]]);
  }, new Map());
}

/** True when `assignSpan` occurs at or after `lambdaSpan` in source order. */
export function isAtOrAfter(assignSpan: Span, lambdaSpan: Span): boolean {
  return (
    assignSpan.line > lambdaSpan.line ||
    (assignSpan.line === lambdaSpan.line && assignSpan.col >= lambdaSpan.col)
  );
}

export function functionScope(definition: FunctionDefNode): FunctionScope {
  const params = definition.params.map((param) => param.name);
  const locals = unique([...params, ...boundNames(definition.body)]);
  const globals = unique(loadedNames(definition.body)).filter((name) => !locals.includes(name));
  return {
    name: definition.name,
    params,
    locals: sorted(locals),
    globals: sorted(globals),
  };
}

/** The names a top-level statement list binds, sorted. */
export function moduleBindings(statements: readonly Statement[]): readonly string[] {
  return sorted(unique(boundNames(statements)));
}

function bindingsOf(statement: Statement): readonly string[] {
  if (statement.kind === 'Assign') {
    return statement.targets.flatMap(targetNames);
  }
  if (statement.kind === 'AugAssign' || statement.kind === 'For') {
    return targetNames(statement.target);
  }
  if (statement.kind === 'FunctionDef') {
    return [statement.name];
  }
  if (statement.kind === 'Import') {
    return statement.names.map(importedModuleName);
  }
  return statement.kind === 'ImportFrom' ? importedFromNames(statement) : [];
}

/** A plain import binds its alias, or else the first part of a dotted name (`import a.b` binds `a`). */
function importedModuleName(alias: AliasNode): string {
  if (alias.asname !== null) {
    return alias.asname;
  }
  const dot = alias.name.indexOf('.');
  return dot < 0 ? alias.name : alias.name.slice(0, dot);
}

/** The names a from-import binds. Wildcard star imports are rejected and bind nothing. */
function importedFromNames(statement: ImportFromNode): readonly string[] {
  return statement.names.flatMap((alias): readonly string[] =>
    alias.name === '*' ? [] : [alias.asname ?? alias.name]
  );
}

function nestedStatements(statement: Statement): readonly Statement[] {
  if (statement.kind === 'If' || statement.kind === 'While' || statement.kind === 'For') {
    return [...statement.body, ...statement.orelse];
  }
  return [];
}

export function targetNames(target: Expression): readonly string[] {
  if (target.kind === 'Name') {
    return [target.id];
  }
  if (target.kind === 'Tuple' || target.kind === 'List') {
    return target.elts.flatMap(targetNames);
  }
  return [];
}

function unique(names: readonly string[]): readonly string[] {
  return [...new Set(names)];
}

function sorted(names: readonly string[]): readonly string[] {
  return sortedBy(names, compareNames);
}

function compareNames(first: string, second: string): number {
  if (first < second) {
    return -1;
  }
  return first > second ? 1 : 0;
}

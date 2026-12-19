import { childrenOf } from '../ast/children';
import type {
  AliasNode,
  Expression,
  FunctionDefNode,
  ImportFromNode,
  PyNode,
  Statement,
} from '../ast/nodes';
import { PYBOT_MEMBERS } from './names';
import { sortedBy } from './order';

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

/** Every name a statement list reads, including inside nested expressions. */
export function loadedNames(statements: readonly Statement[]): readonly string[] {
  return statements
    .flatMap(descendants)
    .flatMap((node): readonly string[] =>
      node.kind === 'Name' && node.ctx === 'Load' ? [node.id] : []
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

/** The names a from-import binds. `from pybot import *` binds every pybot member; no other star import binds any. */
function importedFromNames(statement: ImportFromNode): readonly string[] {
  return statement.names.flatMap((alias) => {
    if (alias.name !== '*') {
      return [alias.asname ?? alias.name];
    }
    return statement.module === 'pybot' ? PYBOT_MEMBERS : [];
  });
}

function nestedStatements(statement: Statement): readonly Statement[] {
  if (statement.kind === 'If' || statement.kind === 'While' || statement.kind === 'For') {
    return [...statement.body, ...statement.orelse];
  }
  return [];
}

function targetNames(target: Expression): readonly string[] {
  if (target.kind === 'Name') {
    return [target.id];
  }
  if (target.kind === 'Tuple' || target.kind === 'List') {
    return target.elts.flatMap(targetNames);
  }
  return [];
}

function descendants(node: PyNode): readonly PyNode[] {
  return [node, ...childrenOf(node).flatMap(descendants)];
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

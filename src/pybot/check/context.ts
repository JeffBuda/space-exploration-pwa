import type { AliasNode, ImportFromNode, ImportNode, Span, Statement } from '../ast/nodes';
import { isImportable, submoduleOf, type ScriptTarget } from './names';
import { moduleBindings, type LocalAssignment } from './scope';

export type { LocalAssignment } from './scope';

/** What the module binds at its top level, and which bound names map to whitelisted modules/submodules. */
export interface ModuleNames {
  readonly bound: ReadonlySet<string>;
  readonly modules: ReadonlyMap<string, string>;
}

/**
 * Where a node sits. `locals` is undefined at the top level and the def's own names inside a def. `inLoop` is
 * true inside the body of a for or while, which is where break and continue are legal.
 */
export interface Context {
  readonly names: ModuleNames;
  readonly locals: ReadonlySet<string> | undefined;
  readonly inLoop: boolean;
  readonly target?: ScriptTarget;
  readonly localAssignments?: ReadonlyMap<string, readonly LocalAssignment[]>;
}

export function moduleContext(body: readonly Statement[], target?: ScriptTarget): Context {
  const base: Context = {
    names: { bound: new Set(moduleBindings(body)), modules: new Map(importedModuleEntries(body)) },
    locals: undefined,
    inLoop: false,
  };
  return target === undefined ? base : { ...base, target };
}

export function bodyContext(
  names: ModuleNames,
  locals: ReadonlySet<string>,
  localAssignments?: ReadonlyMap<string, readonly LocalAssignment[]>
): Context {
  return localAssignments === undefined
    ? { names, locals, inLoop: false }
    : { names, locals, inLoop: false, localAssignments };
}

export function childScopeContext(
  context: Context,
  addedLocals: readonly string[],
  loopTargets: readonly { readonly name: string; readonly span: Span }[] = []
): Context {
  const locals = new Set([...(context.locals ?? []), ...addedLocals]);
  const nextAssignments = new Map(context.localAssignments ?? []);
  const updated = loopTargets.reduce<ReadonlyMap<string, readonly LocalAssignment[]>>(
    (map, item): ReadonlyMap<string, readonly LocalAssignment[]> => {
      const prev = map.get(item.name) ?? [];
      return new Map([...map, [item.name, [...prev, { span: item.span, inLoop: true }]]]);
    },
    nextAssignments
  );
  return { ...context, locals, inLoop: false, localAssignments: updated };
}

export function loopContext(context: Context): Context {
  return { ...context, inLoop: true };
}

function plainImportEntry(alias: AliasNode): readonly (readonly [string, string])[] {
  if (!isImportable(alias.name)) {
    return [];
  }
  if (alias.asname !== null) {
    return [[alias.asname, alias.name]];
  }
  const dot = alias.name.indexOf('.');
  const root = dot < 0 ? alias.name : alias.name.slice(0, dot);
  return isImportable(root) ? [[root, root]] : [];
}

function plainImportEntries(statement: ImportNode): readonly (readonly [string, string])[] {
  return statement.names.flatMap(plainImportEntry);
}

function fromImportEntries(statement: ImportFromNode): readonly (readonly [string, string])[] {
  if (statement.level > 0 || statement.module === null || !isImportable(statement.module)) {
    return [];
  }
  const parent = statement.module;
  return statement.names.flatMap((alias): readonly (readonly [string, string])[] => {
    const sub = submoduleOf(parent, alias.name);
    return sub === undefined ? [] : [[alias.asname ?? alias.name, sub]];
  });
}

/** Maps each module or submodule binding (`import math`, `from pybot.v1 import cargo as c`) to its canonical module name. */
function importedModuleEntries(body: readonly Statement[]): readonly (readonly [string, string])[] {
  return body.flatMap((statement): readonly (readonly [string, string])[] => {
    if (statement.kind === 'Import') {
      return plainImportEntries(statement);
    }
    return statement.kind === 'ImportFrom' ? fromImportEntries(statement) : [];
  });
}

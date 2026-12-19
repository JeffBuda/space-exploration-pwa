import type { Statement } from '../ast/nodes';
import { isImportable } from './names';
import { moduleBindings } from './scope';

/** What the module binds at its top level, and which of its names are whole-module imports. */
export interface ModuleNames {
  readonly bound: ReadonlySet<string>;
  readonly modules: ReadonlySet<string>;
}

/**
 * Where a node sits. `locals` is undefined at the top level and the def's own names inside a def. `inLoop` is
 * true inside the body of a for or while, which is where break and continue are legal.
 */
export interface Context {
  readonly names: ModuleNames;
  readonly locals: ReadonlySet<string> | undefined;
  readonly inLoop: boolean;
}

export function moduleContext(body: readonly Statement[]): Context {
  return {
    names: { bound: new Set(moduleBindings(body)), modules: new Set(wholeModuleImports(body)) },
    locals: undefined,
    inLoop: false,
  };
}

export function bodyContext(names: ModuleNames, locals: ReadonlySet<string>): Context {
  return { names, locals, inLoop: false };
}

export function loopContext(context: Context): Context {
  return { ...context, inLoop: true };
}

/** `import math` binds the module name, so member reads through it can be checked (PB-138). */
function wholeModuleImports(body: readonly Statement[]): readonly string[] {
  return body.flatMap((statement): readonly string[] =>
    statement.kind === 'Import'
      ? statement.names
          .filter((alias) => alias.asname === null && isImportable(alias.name))
          .map((alias) => alias.name)
      : []
  );
}

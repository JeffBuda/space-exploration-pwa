import type { ModuleNode } from '../ast/nodes';
import { parseSource } from '../grammar/parse';
import { aliasDiagnostics } from './alias';
import { moduleContext } from './context';
import { sortDiagnostics, type Diagnostic } from './diagnostic';
import type { ScriptTarget } from './names';
import { parseDiagnostic } from './parseErrors';
import { mainShape } from './topLevel';
import { checkStatements } from './statements';
import { functionScope, moduleBindings, type FunctionScope } from './scope';

export type { ScriptTarget } from './names';

/** Optional static-check configuration, including compile-time script target capability validation. */
export interface CheckOptions {
  readonly target?: ScriptTarget;
}

/** A script Check accepts: its tree, its top-level defs with their scopes, and the names it binds at the top. */
export interface CheckedProgram {
  readonly module: ModuleNode;
  readonly functions: readonly FunctionScope[];
  readonly bindings: readonly string[];
}

export type CheckOutcome =
  | { readonly ok: true; readonly program: CheckedProgram }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

/**
 * Checks PyBot source before it runs (LANGUAGE.md section 2). A parse failure is reported alone, because the tree
 * after it is not trustworthy. Otherwise every outermost refusal is reported in source order. The main-shape rules
 * only apply to a script that has no other refusal, and the aliasing rule (LANGUAGE.md section 3) only to a script
 * that has none of those, so the player sees the real problem first.
 */
export function checkSource(source: string, options?: CheckOptions): CheckOutcome {
  const parsed = parseSource(source);
  if (!parsed.ok) {
    return { ok: false, diagnostics: [parseDiagnostic(parsed.error)] };
  }
  const diagnostics = checkModule(parsed.module, options?.target);
  if (diagnostics.length > 0) {
    return { ok: false, diagnostics: sortDiagnostics(diagnostics) };
  }
  return { ok: true, program: programOf(parsed.module) };
}

function checkModule(module: ModuleNode, target?: ScriptTarget): readonly Diagnostic[] {
  const content = checkStatements(module.body, moduleContext(module.body, target));
  if (content.length > 0) {
    return content;
  }
  const shape = mainShape(module.body);
  return shape.length > 0 ? shape : aliasDiagnostics(module);
}

function programOf(module: ModuleNode): CheckedProgram {
  return {
    module,
    functions: module.body.flatMap((statement): readonly FunctionScope[] =>
      statement.kind === 'FunctionDef' ? [functionScope(statement)] : []
    ),
    bindings: moduleBindings(module.body),
  };
}

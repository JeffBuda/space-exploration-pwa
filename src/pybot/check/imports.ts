import type { AliasNode, ImportFromNode, ImportNode } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import {
  isImportable,
  membersOf,
  memberTargetOf,
  moduleTargetOf,
  RESERVED_NAMES,
  targetLabel,
  type ScriptTarget,
} from './names';

/**
 * An import sits at the top level and names a whitelisted module (PLAN.md §4.1). Its names must be
 * v1 members of that module, wildcard (`*`) imports are rejected, and target-scoped checks reject
 * capabilities that belong to a different craft (`ship` vs `probe`).
 */
export function importDiagnostics(
  statement: ImportNode | ImportFromNode,
  context: Context
): readonly Diagnostic[] {
  if (context.locals !== undefined) {
    return [diagnostic('import.not_top_level', statement.span)];
  }
  return statement.kind === 'Import'
    ? plainImport(statement, context.target)
    : fromImport(statement, context.target);
}

function targetMismatch(
  subject: string,
  required: ScriptTarget | 'shared',
  active: ScriptTarget | undefined,
  span: AliasNode['span']
): readonly Diagnostic[] {
  if (active === undefined || required === 'shared' || required === active) {
    return [];
  }
  return [diagnostic('import.wrong_target', span, subject, targetLabel(required))];
}

function plainImport(
  statement: ImportNode,
  target: ScriptTarget | undefined
): readonly Diagnostic[] {
  return statement.names.flatMap((alias): readonly Diagnostic[] => {
    if (!isImportable(alias.name)) {
      return [diagnostic('import.module', alias.span, alias.name)];
    }
    return [
      ...targetMismatch(alias.name, moduleTargetOf(alias.name), target, alias.span),
      ...aliasDiagnostics(alias),
    ];
  });
}

function fromImport(
  statement: ImportFromNode,
  target: ScriptTarget | undefined
): readonly Diagnostic[] {
  if (statement.level > 0 || statement.module === null) {
    return [diagnostic('unsupported.relative_import', statement.span)];
  }
  const moduleName = statement.module;
  if (statement.names.some((alias) => alias.name === '*')) {
    return [diagnostic('unsupported.star_import', statement.span, moduleName)];
  }
  if (!isImportable(moduleName)) {
    return [diagnostic('import.module', statement.span, moduleName)];
  }
  const modMismatch = targetMismatch(
    moduleName,
    moduleTargetOf(moduleName),
    target,
    statement.span
  );
  if (modMismatch.length > 0) {
    return modMismatch;
  }
  return statement.names.flatMap((alias): readonly Diagnostic[] => {
    if (!membersOf(moduleName).includes(alias.name)) {
      return [diagnostic('import.member', alias.span, alias.name, moduleName)];
    }
    return [
      ...targetMismatch(
        `${moduleName}.${alias.name}`,
        memberTargetOf(moduleName, alias.name),
        target,
        alias.span
      ),
      ...aliasDiagnostics(alias),
    ];
  });
}

/** Renaming an import onto a different reserved game name is refused; same-name or non-reserved aliases are allowed. */
function aliasDiagnostics(alias: AliasNode): readonly Diagnostic[] {
  if (alias.asname === null || alias.asname === alias.name) {
    return [];
  }
  return RESERVED_NAMES.includes(alias.asname)
    ? [diagnostic('name.reserved', alias.span, alias.asname)]
    : [];
}

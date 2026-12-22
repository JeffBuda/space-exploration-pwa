import type { AliasNode, ImportFromNode, ImportNode } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { isImportable, membersOf, RESERVED_NAMES } from './names';

/**
 * An import sits at the top level and names a whitelisted module (PLAN.md §4.1). Its names must be
 * v1 members of that module, and wildcard (`*`) imports are rejected for every module.
 */
export function importDiagnostics(
  statement: ImportNode | ImportFromNode,
  context: Context
): readonly Diagnostic[] {
  if (context.locals !== undefined) {
    return [diagnostic('import.not_top_level', statement.span)];
  }
  return statement.kind === 'Import' ? plainImport(statement) : fromImport(statement);
}

function plainImport(statement: ImportNode): readonly Diagnostic[] {
  return statement.names.flatMap((alias) =>
    isImportable(alias.name)
      ? aliasDiagnostics(alias)
      : [diagnostic('import.module', alias.span, alias.name)]
  );
}

function fromImport(statement: ImportFromNode): readonly Diagnostic[] {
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
  return statement.names.flatMap((alias) =>
    membersOf(moduleName).includes(alias.name)
      ? aliasDiagnostics(alias)
      : [diagnostic('import.member', alias.span, alias.name, moduleName)]
  );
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

import type { AliasNode, ImportFromNode, ImportNode } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { isImportable, membersOf } from './names';

/**
 * An import sits at the top level and names a whitelisted module (LANGUAGE.md section 4, PB-048). Its names must be
 * v1 members of that module (PB-138), and only `from pybot import *` may use a star (PB-144).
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
    return moduleName === 'pybot'
      ? []
      : [diagnostic('unsupported.star_import', statement.span, moduleName)];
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

function aliasDiagnostics(alias: AliasNode): readonly Diagnostic[] {
  return alias.asname === null ? [] : [diagnostic('unsupported.import_alias', alias.span)];
}

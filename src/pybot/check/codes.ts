import type { UnsupportedConstruct } from '../ast/nodes';

/** The ladder step (LANGUAGE.md section 10) that adds a refused construct. */
export type LadderStep = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'L7' | 'L8' | 'L9' | 'L10';

/** Refusals from the pre-pass and the parser (SPEC section 1, PB-042). */
export type ParseCode =
  | 'too_large'
  | 'too_many_lines'
  | 'line_too_long'
  | 'tab'
  | 'control_character'
  | 'non_ascii'
  | 'nesting'
  | 'block_nesting'
  | 'unindent_mismatch'
  | 'too_deep'
  | 'syntax';

/** A construct the grammar recognises and the VM does not run (PB-042). */
export type UnsupportedCode =
  | `unsupported.${UnsupportedConstruct}`
  | 'unsupported.ternary'
  | 'unsupported.nested_def'
  | 'unsupported.decorator'
  | 'unsupported.loop_else'
  | 'unsupported.operator'
  | 'unsupported.import_alias'
  | 'unsupported.star_import'
  | 'unsupported.relative_import';

/** Names: reserved host names, unavailable builtins, helpers that need an import, and undefined names (PB-144). */
export type NameCode =
  | 'name.reserved'
  | 'name.unavailable'
  | 'name.undefined'
  | 'name.helper_not_imported'
  | 'parameter.duplicate'
  | 'parameter.default_order';

/** Structure: the top level, main, imports, operators on None, builtin arity, dict keys and loop control. */
export type StructureCode =
  | 'top_level.not_allowed'
  | 'top_level.not_constant'
  | 'main.missing'
  | 'main.not_def'
  | 'main.parameters'
  | 'import.module'
  | 'import.member'
  | 'import.not_top_level'
  | 'import.wrong_target'
  | 'compare.is_not_none'
  | 'call.round_arity'
  | 'call.duplicate_keyword'
  | 'lambda.capture_reassigned'
  | 'dict.key_type'
  | 'control.break_outside_loop'
  | 'control.continue_outside_loop'
  | 'iterator.kept';

/** An assignment target that is an attribute: game records are read-only, so no attribute can be assigned (API.md section 2). */
export type AssignCode = 'assign.attribute';

/** A parameter or `->` annotation that is not a type PyBot can name (LANGUAGE.md section 2). */
export type AnnotationCode = 'annotation.not_type';

/** A list or dict that Python would change in place while something else could still see it (PB-125, PB-126). */
export type AliasCode =
  | 'alias.parameter'
  | 'alias.module_level'
  | 'alias.shared'
  | 'alias.augment'
  | 'alias.escapes'
  | 'alias.nested'
  | 'alias.loop'
  | 'alias.order'
  | 'alias.unnamed'
  | 'alias.memory_value'
  | 'alias.memory_read'
  | 'alias.memory_bare'
  | 'alias.memory_method';

export type DiagnosticCode =
  ParseCode | UnsupportedCode | NameCode | StructureCode | AssignCode | AnnotationCode | AliasCode;

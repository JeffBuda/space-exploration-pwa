import type { Span, UnsupportedConstruct } from '../ast/nodes';

export type ParseErrorCode =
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
  | 'unsupported'
  | 'syntax';

export interface ParseError {
  readonly code: ParseErrorCode;
  readonly span: Span;
  readonly construct?: UnsupportedConstruct;
}

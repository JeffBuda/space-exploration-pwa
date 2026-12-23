/** Operator, literal, and parse-wide unsupported construct unions shared by the PyBot AST. */

export type ExprContext = 'Load' | 'Store' | 'Del';

export type BinaryOperator =
  | 'Add'
  | 'Sub'
  | 'Mult'
  | 'MatMult'
  | 'Div'
  | 'FloorDiv'
  | 'Mod'
  | 'Pow'
  | 'LShift'
  | 'RShift'
  | 'BitOr'
  | 'BitXor'
  | 'BitAnd';

export type UnaryOperator = 'Not' | 'Invert' | 'UAdd' | 'USub';
export type BoolOperator = 'And' | 'Or';
export type CompareOperator =
  'Eq' | 'NotEq' | 'Lt' | 'LtE' | 'Gt' | 'GtE' | 'Is' | 'IsNot' | 'In' | 'NotIn';

export type Literal =
  | { readonly type: 'int'; readonly value: bigint }
  | { readonly type: 'float'; readonly value: number }
  | { readonly type: 'bool'; readonly value: boolean }
  | { readonly type: 'str'; readonly value: string }
  | { readonly type: 'None'; readonly value: null };

/** A parse-wide construct the grammar recognises but the VM does not run (PB-042). Check names it. */
export type UnsupportedConstruct =
  | 'yield'
  | 'await'
  | 'walrus'
  | 'comprehension'
  | 'set'
  | 'slice'
  | 'triple_quoted_string'
  | 'f_string'
  | 'bytes'
  | 'raw_string'
  | 'unicode_name_escape'
  | 'hex_number'
  | 'octal_number'
  | 'binary_number'
  | 'complex_number'
  | 'class'
  | 'try'
  | 'with'
  | 'async'
  | 'global'
  | 'nonlocal'
  | 'del'
  | 'assert'
  | 'raise'
  | 'semicolon'
  | 'backslash_continuation';

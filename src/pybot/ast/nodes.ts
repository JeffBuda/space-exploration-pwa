/** Typed PyBot AST. Kinds and fields mirror CPython's `ast` module, so the golden in tests/pybot compares directly. */

export interface Span {
  readonly line: number;
  readonly col: number;
  readonly endLine: number;
  readonly endCol: number;
}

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
  | 'lambda'
  | 'yield'
  | 'await'
  | 'walrus'
  | 'comprehension'
  | 'set'
  | 'slice'
  | 'keyword_argument'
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

interface Located {
  readonly span: Span;
}

export interface AliasNode extends Located {
  readonly kind: 'alias';
  readonly name: string;
  readonly asname: string | null;
}

export interface ParamNode extends Located {
  readonly kind: 'arg';
  readonly name: string;
  readonly default: Expression | null;
}

export interface ModuleNode extends Located {
  readonly kind: 'Module';
  readonly body: readonly Statement[];
}

export interface ExprStatement extends Located {
  readonly kind: 'Expr';
  readonly value: Expression;
}

export interface AssignNode extends Located {
  readonly kind: 'Assign';
  readonly targets: readonly Expression[];
  readonly value: Expression;
}

export interface AugAssignNode extends Located {
  readonly kind: 'AugAssign';
  readonly target: Expression;
  readonly op: BinaryOperator;
  readonly value: Expression;
}

export interface IfNode extends Located {
  readonly kind: 'If';
  readonly test: Expression;
  readonly body: readonly Statement[];
  readonly orelse: readonly Statement[];
}

export interface WhileNode extends Located {
  readonly kind: 'While';
  readonly test: Expression;
  readonly body: readonly Statement[];
  readonly orelse: readonly Statement[];
}

export interface ForNode extends Located {
  readonly kind: 'For';
  readonly target: Expression;
  readonly iter: Expression;
  readonly body: readonly Statement[];
  readonly orelse: readonly Statement[];
}

export interface FunctionDefNode extends Located {
  readonly kind: 'FunctionDef';
  readonly name: string;
  readonly params: readonly ParamNode[];
  readonly body: readonly Statement[];
  readonly decorators: readonly Expression[];
}

export interface ReturnNode extends Located {
  readonly kind: 'Return';
  readonly value: Expression | null;
}

export interface KeywordStatement extends Located {
  readonly kind: 'Break' | 'Continue' | 'Pass';
}

export interface ImportNode extends Located {
  readonly kind: 'Import';
  readonly names: readonly AliasNode[];
}

export interface ImportFromNode extends Located {
  readonly kind: 'ImportFrom';
  readonly module: string | null;
  readonly names: readonly AliasNode[];
  readonly level: number;
}

export interface InvalidNode extends Located {
  readonly kind: 'Invalid';
  readonly code: 'syntax' | 'too_deep';
}

export interface UnsupportedNode extends Located {
  readonly kind: 'Unsupported';
  readonly construct: UnsupportedConstruct;
  readonly children: readonly PyNode[];
}

export interface NameNode extends Located {
  readonly kind: 'Name';
  readonly id: string;
  readonly ctx: ExprContext;
}

export interface ConstantNode extends Located {
  readonly kind: 'Constant';
  readonly literal: Literal;
}

export interface BinOpNode extends Located {
  readonly kind: 'BinOp';
  readonly left: Expression;
  readonly op: BinaryOperator;
  readonly right: Expression;
}

export interface UnaryOpNode extends Located {
  readonly kind: 'UnaryOp';
  readonly op: UnaryOperator;
  readonly operand: Expression;
}

export interface BoolOpNode extends Located {
  readonly kind: 'BoolOp';
  readonly op: BoolOperator;
  readonly values: readonly Expression[];
}

export interface CompareNode extends Located {
  readonly kind: 'Compare';
  readonly left: Expression;
  readonly ops: readonly CompareOperator[];
  readonly comparators: readonly Expression[];
}

export interface IfExpNode extends Located {
  readonly kind: 'IfExp';
  readonly test: Expression;
  readonly body: Expression;
  readonly orelse: Expression;
}

export interface CallNode extends Located {
  readonly kind: 'Call';
  readonly func: Expression;
  readonly args: readonly Expression[];
}

export interface AttributeNode extends Located {
  readonly kind: 'Attribute';
  readonly value: Expression;
  readonly attr: string;
  readonly ctx: ExprContext;
}

export interface SubscriptNode extends Located {
  readonly kind: 'Subscript';
  readonly value: Expression;
  readonly slice: Expression;
  readonly ctx: ExprContext;
}

export interface SequenceNode extends Located {
  readonly kind: 'Tuple' | 'List';
  readonly elts: readonly Expression[];
  readonly ctx: ExprContext;
}

export interface DictNode extends Located {
  readonly kind: 'Dict';
  readonly keys: readonly Expression[];
  readonly values: readonly Expression[];
}

export type Statement =
  | ExprStatement
  | AssignNode
  | AugAssignNode
  | IfNode
  | WhileNode
  | ForNode
  | FunctionDefNode
  | ReturnNode
  | KeywordStatement
  | ImportNode
  | ImportFromNode
  | InvalidNode
  | UnsupportedNode;

export type Expression =
  | NameNode
  | ConstantNode
  | BinOpNode
  | UnaryOpNode
  | BoolOpNode
  | CompareNode
  | IfExpNode
  | CallNode
  | AttributeNode
  | SubscriptNode
  | SequenceNode
  | DictNode
  | UnsupportedNode
  | InvalidNode;

export type PyNode = ModuleNode | Statement | Expression | AliasNode | ParamNode;

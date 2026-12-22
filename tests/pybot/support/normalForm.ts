import type { ConstantNode, Expression, PyNode, Statement } from '../../../src/pybot/ast/nodes';

/**
 * The TypeScript twin of scripts/pybot/ast_oracle.py: projects a PyBot AST onto the same normal
 * form CPython's ast module gives (kinds, fields, operator names, no positions). Golden tests compare
 * the two with deep equality (PB-040).
 */
export type Json =
  string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

const many = (nodes: readonly PyNode[]): Json => nodes.map(toNormalForm);

function constant(node: ConstantNode): Json {
  const literal = node.literal;
  const value = literal.type === 'int' ? literal.value.toString() : literal.value;
  return { kind: 'Constant', type: literal.type, value };
}

function sequence(node: {
  kind: 'Tuple' | 'List';
  elts: readonly Expression[];
  ctx: string;
}): Json {
  return { kind: node.kind, elts: many(node.elts), ctx: node.ctx };
}

function statementFields(node: Statement): Json {
  switch (node.kind) {
    case 'Expr':
      return { kind: 'Expr', value: toNormalForm(node.value) };
    case 'Assign':
      return { kind: 'Assign', targets: many(node.targets), value: toNormalForm(node.value) };
    case 'AugAssign':
      return {
        kind: 'AugAssign',
        target: toNormalForm(node.target),
        op: node.op,
        value: toNormalForm(node.value),
      };
    case 'If':
      return {
        kind: 'If',
        test: toNormalForm(node.test),
        body: many(node.body),
        orelse: many(node.orelse),
      };
    case 'While':
      return {
        kind: 'While',
        test: toNormalForm(node.test),
        body: many(node.body),
        orelse: many(node.orelse),
      };
    case 'For':
      return {
        kind: 'For',
        target: toNormalForm(node.target),
        iter: toNormalForm(node.iter),
        body: many(node.body),
        orelse: many(node.orelse),
      };
    case 'FunctionDef':
      return {
        kind: 'FunctionDef',
        name: node.name,
        params: node.params.map((param) => param.name),
        body: many(node.body),
        decorators: many(node.decorators),
      };
    case 'Return':
      return { kind: 'Return', value: node.value === null ? null : toNormalForm(node.value) };
    case 'Break':
    case 'Continue':
    case 'Pass':
      return { kind: node.kind };
    case 'Import':
      return { kind: 'Import', names: many(node.names) };
    case 'ImportFrom':
      return {
        kind: 'ImportFrom',
        module: node.module,
        names: many(node.names),
        level: node.level,
      };
    case 'Invalid':
      return { kind: 'Invalid', code: node.code };
    case 'Unsupported':
      return { kind: 'Unsupported', construct: node.construct };
  }
}

function expressionFields(node: Expression): Json {
  switch (node.kind) {
    case 'Name':
      return { kind: 'Name', id: node.id, ctx: node.ctx };
    case 'Constant':
      return constant(node);
    case 'BinOp':
      return {
        kind: 'BinOp',
        left: toNormalForm(node.left),
        op: node.op,
        right: toNormalForm(node.right),
      };
    case 'UnaryOp':
      return { kind: 'UnaryOp', op: node.op, operand: toNormalForm(node.operand) };
    case 'BoolOp':
      return { kind: 'BoolOp', op: node.op, values: many(node.values) };
    case 'Compare':
      return {
        kind: 'Compare',
        left: toNormalForm(node.left),
        ops: [...node.ops],
        comparators: many(node.comparators),
      };
    case 'IfExp':
      return {
        kind: 'IfExp',
        test: toNormalForm(node.test),
        body: toNormalForm(node.body),
        orelse: toNormalForm(node.orelse),
      };
    case 'Call':
      return node.keywords.length === 0
        ? { kind: 'Call', func: toNormalForm(node.func), args: many(node.args) }
        : {
            kind: 'Call',
            func: toNormalForm(node.func),
            args: many(node.args),
            keywords: many(node.keywords),
          };
    case 'Lambda':
      return {
        kind: 'Lambda',
        params: node.params.map((param) => param.name),
        defaults: node.params.flatMap((param) =>
          param.default === null ? [] : [toNormalForm(param.default)]
        ),
        body: toNormalForm(node.body),
      };
    case 'ListComp':
      return {
        kind: 'ListComp',
        elt: toNormalForm(node.elt),
        generators: many(node.generators),
      };
    case 'Attribute':
      return { kind: 'Attribute', value: toNormalForm(node.value), attr: node.attr, ctx: node.ctx };
    case 'Subscript':
      return {
        kind: 'Subscript',
        value: toNormalForm(node.value),
        slice: toNormalForm(node.slice),
        ctx: node.ctx,
      };
    case 'Tuple':
    case 'List':
      return sequence(node);
    case 'Dict':
      return { kind: 'Dict', keys: many(node.keys), values: many(node.values) };
    case 'Unsupported':
      return { kind: 'Unsupported', construct: node.construct };
    case 'Invalid':
      return { kind: 'Invalid', code: node.code };
  }
}

export function toNormalForm(node: PyNode): Json {
  if (node.kind === 'Module') {
    return { kind: 'Module', body: many(node.body) };
  }
  if (node.kind === 'alias') {
    return { kind: 'alias', name: node.name, asname: node.asname };
  }
  if (node.kind === 'arg') {
    return { kind: 'arg', name: node.name };
  }
  if (node.kind === 'keyword') {
    return { kind: 'keyword', arg: node.arg, value: toNormalForm(node.value) };
  }
  if (node.kind === 'comprehension') {
    return {
      kind: 'comprehension',
      target: toNormalForm(node.target),
      iter: toNormalForm(node.iter),
      ifs: many(node.ifs),
    };
  }
  return isExpression(node) ? expressionFields(node) : statementFields(node);
}

const EXPRESSION_KINDS = new Set<string>([
  'Name',
  'Constant',
  'BinOp',
  'UnaryOp',
  'BoolOp',
  'Compare',
  'IfExp',
  'Lambda',
  'ListComp',
  'Call',
  'Attribute',
  'Subscript',
  'Tuple',
  'List',
  'Dict',
]);

function isExpression(node: Expression | Statement): node is Expression {
  return EXPRESSION_KINDS.has(node.kind);
}

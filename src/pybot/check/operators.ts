import type { BinaryOperator, UnaryOperator } from '../ast/nodes';

/** The symbol a player typed for each binary operator, so a refusal can quote it. */
export const BINARY_SYMBOLS: Readonly<Record<BinaryOperator, string>> = Object.freeze({
  Add: '+',
  Sub: '-',
  Mult: '*',
  MatMult: '@',
  Div: '/',
  FloorDiv: '//',
  Mod: '%',
  Pow: '**',
  LShift: '<<',
  RShift: '>>',
  BitOr: '|',
  BitXor: '^',
  BitAnd: '&',
});

export const UNARY_SYMBOLS: Readonly<Record<UnaryOperator, string>> = Object.freeze({
  Not: 'not',
  Invert: '~',
  UAdd: '+',
  USub: '-',
});

/** LANGUAGE.md section 2: the binary operators v1 runs. Bitwise and matrix operators are not in v1. */
const BINARY_V1: readonly BinaryOperator[] = Object.freeze<readonly BinaryOperator[]>([
  'Add',
  'Sub',
  'Mult',
  'Div',
  'FloorDiv',
  'Mod',
  'Pow',
]);

/** LANGUAGE.md section 2: the augmented assignments v1 runs. `**=` is not among them. */
const AUGMENTED_V1: readonly BinaryOperator[] = Object.freeze<readonly BinaryOperator[]>([
  'Add',
  'Sub',
  'Mult',
  'Div',
  'FloorDiv',
  'Mod',
]);

export function isBinaryV1(operator: BinaryOperator): boolean {
  return BINARY_V1.includes(operator);
}

export function isAugmentedV1(operator: BinaryOperator): boolean {
  return AUGMENTED_V1.includes(operator);
}

/** Invert (`~`) is the only unary operator v1 refuses. */
export function isUnaryV1(operator: UnaryOperator): boolean {
  return operator !== 'Invert';
}

export function augmentedSymbol(operator: BinaryOperator): string {
  return `${BINARY_SYMBOLS[operator]}=`;
}

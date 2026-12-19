import { describe, expect, it } from 'vitest';
import type { Expression, Span, Statement } from '../ast/nodes';
import { moduleContext } from './context';
import { checkExpression } from './expressions';
import { checkStatement } from './statements';

const SPAN: Span = { line: 2, col: 5, endLine: 2, endCol: 9 };
const context = moduleContext([]);

describe('an invalid node is refused with its parser code, never passed silently', () => {
  it('refuses an invalid statement', () => {
    const invalid: Statement = { kind: 'Invalid', code: 'syntax', span: SPAN };
    expect(checkStatement(invalid, context).map((item) => item.code)).toEqual(['syntax']);
  });

  it('refuses an invalid expression', () => {
    const invalid: Expression = { kind: 'Invalid', code: 'too_deep', span: SPAN };
    expect(checkExpression(invalid, context).map((item) => item.code)).toEqual(['too_deep']);
  });
});

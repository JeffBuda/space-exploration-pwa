import { childrenOf } from '../ast/children';
import type { InvalidNode, ModuleNode, PyNode } from '../ast/nodes';
import { BUILD } from './builders';
import type { ParseError } from './errors';
import { KEYWORDS } from './keywords';
import { parse as parseText } from './parser.generated';
import { createPositions } from './positions';
import { prepareSource } from './prepare';

export type ParseOutcome =
  | { readonly ok: true; readonly module: ModuleNode }
  | { readonly ok: false; readonly error: ParseError };

/** The first Invalid node in source order, or undefined when the tree has none. */
function firstInvalid(node: PyNode): InvalidNode | undefined {
  if (node.kind === 'Invalid') {
    return node;
  }
  return childrenOf(node).reduce<InvalidNode | undefined>(
    (found, child) => found ?? firstInvalid(child),
    undefined
  );
}

function isModule(value: unknown): value is ModuleNode {
  return typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'Module';
}

/** Turns the untyped parser result into an outcome. The grammar always returns a Module, so the fallback is a guard. */
function toOutcome(value: unknown): ParseOutcome {
  if (!isModule(value)) {
    return {
      ok: false,
      error: { code: 'syntax', span: { line: 1, col: 1, endLine: 1, endCol: 1 } },
    };
  }
  const invalid = firstInvalid(value);
  return invalid === undefined
    ? { ok: true, module: value }
    : { ok: false, error: { code: invalid.code, span: invalid.span } };
}

/** Parses PyBot source. Every failure is a ParseError with its code and span; the parser never throws. */
export function parseSource(source: string): ParseOutcome {
  const prepared = prepareSource(source);
  if (!prepared.ok) {
    return { ok: false, error: prepared.error };
  }
  const positions = createPositions(source);
  const span = (start: number, end: number) =>
    positions.span(prepared.toSource(start), prepared.toSource(end));
  return toOutcome(parseText(prepared.text, { build: BUILD, span, keywords: KEYWORDS }));
}

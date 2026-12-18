import { PYBOT_LIMITS } from '../limits';
import type { ParseError, ParseErrorCode } from './errors';
import type { Positions } from './positions';
import type { Token, TokenKind } from './tokens';

const INDENT = '\u0001';
const DEDENT = '\u0002';

const OPENERS = '([{';
const CLOSERS = ')]}';
const UNARY_SIGNS = '+-~';
/** Right-nesting tokens that start a sub-expression, so the grammar recurses once more (PB-142). */
const RIGHT_WORDS: readonly string[] = Object.freeze(['lambda', 'yield', 'await', 'else']);
/** Words after which an operand must follow, so a following - or not is a prefix operator. */
const OPERAND_WORDS: readonly string[] = Object.freeze([
  'and',
  'or',
  'not',
  'in',
  'is',
  'if',
  'elif',
  'else',
  'lambda',
  'return',
  'yield',
  'await',
  'while',
  'for',
  'assert',
  'del',
  'raise',
  'with',
  'from',
]);

interface Scan {
  /** The transformed text, same length as the source plus the inserted markers. */
  readonly out: string;
  /** Output offsets of the INDENT and DEDENT markers, ascending. */
  readonly markers: readonly number[];
  /** Source offsets of the open brackets, innermost last. */
  readonly brackets: readonly number[];
  /** Indentation levels of the open blocks, the module level 0 at the bottom. */
  readonly indents: readonly number[];
  readonly lineStart: boolean;
  readonly rightNested: number;
  readonly expectOperand: boolean;
  readonly error: ParseError | undefined;
}

const INITIAL: Scan = Object.freeze({
  out: '',
  markers: [],
  brackets: [],
  indents: [0],
  lineStart: true,
  rightNested: 0,
  expectOperand: true,
  error: undefined,
});

function fail(state: Scan, positions: Positions, token: Token, code: ParseErrorCode): Scan {
  return {
    ...state,
    error: { code, span: positions.span(token.start, token.start + token.text.length) },
  };
}

function emit(state: Scan, text: string): Scan {
  return { ...state, out: state.out + text };
}

function insertMarkers(state: Scan, text: string): Scan {
  const at = state.out.length;
  const offsets = Array.from(text, (_char, index) => at + index);
  return { ...state, out: state.out + text, markers: [...state.markers, ...offsets] };
}

function countRight(state: Scan, token: Token, positions: Positions): Scan {
  const rightNested = state.rightNested + 1;
  const counted = { ...state, rightNested };
  return rightNested > PYBOT_LIMITS.maxRightNestedTokens
    ? fail(counted, positions, token, 'too_deep')
    : counted;
}

function openBracket(state: Scan, token: Token, positions: Positions): Scan {
  const brackets = [...state.brackets, token.start];
  const opened = { ...state, brackets, expectOperand: true };
  return brackets.length > PYBOT_LIMITS.maxBracketDepth
    ? fail(opened, positions, token, 'nesting')
    : opened;
}

function openBlock(state: Scan, token: Token, width: number, positions: Positions): Scan {
  const indents = [...state.indents, width];
  const opened = insertMarkers({ ...state, indents }, INDENT);
  return indents.length - 1 > PYBOT_LIMITS.maxBlockDepth
    ? fail(opened, positions, token, 'block_nesting')
    : opened;
}

function closeBlocks(state: Scan, token: Token, width: number, positions: Positions): Scan {
  const indents = state.indents.filter((level) => level <= width);
  const dedents = state.indents.length - indents.length;
  const closed = insertMarkers({ ...state, indents }, DEDENT.repeat(dedents));
  return (indents.at(-1) ?? 0) === width
    ? closed
    : fail(closed, positions, token, 'unindent_mismatch');
}

/** Opens or closes blocks for a logical line whose indentation is `width` (LANGUAGE.md section 1). */
function indentLine(state: Scan, token: Token, width: number, positions: Positions): Scan {
  const top = state.indents.at(-1) ?? 0;
  const leveled =
    width > top
      ? openBlock(state, token, width, positions)
      : closeBlocks(state, token, width, positions);
  return { ...leveled, lineStart: false };
}

function isCode(next: Token | undefined): boolean {
  return next !== undefined && next.kind !== 'comment' && next.kind !== 'newline';
}

function blank(state: Scan, token: Token): Scan {
  return emit(state, ' '.repeat(token.text.length));
}

function atLineStart(
  state: Scan,
  token: Token,
  next: Token | undefined,
  positions: Positions
): Scan {
  if (token.kind === 'spaces') {
    return isCode(next)
      ? emit(indentLine(state, token, token.text.length, positions), token.text)
      : emit(state, token.text);
  }
  if (token.kind === 'comment') {
    return blank(state, token);
  }
  if (token.kind === 'newline') {
    return emit(state, '\n');
  }
  return inLogicalLine(indentLine(state, token, 0, positions), token, positions);
}

function endOfLine(state: Scan): Scan {
  if (state.brackets.length > 0) {
    return emit(state, ' ');
  }
  return { ...emit(state, '\n'), lineStart: true, rightNested: 0, expectOperand: true };
}

function word(state: Scan, token: Token, positions: Positions): Scan {
  const prefixNot = token.text === 'not' && state.expectOperand;
  const counted =
    RIGHT_WORDS.includes(token.text) || prefixNot ? countRight(state, token, positions) : state;
  return emit({ ...counted, expectOperand: OPERAND_WORDS.includes(token.text) }, token.text);
}

function closer(state: Scan, text: string): Scan {
  return emit({ ...state, brackets: state.brackets.slice(0, -1), expectOperand: false }, text);
}

function symbol(state: Scan, token: Token, positions: Positions): Scan {
  const char = token.text;
  if (OPENERS.includes(char)) {
    return emit(openBracket(state, token, positions), char);
  }
  if (CLOSERS.includes(char)) {
    return closer(state, char);
  }
  const unary = UNARY_SIGNS.includes(char) && state.expectOperand;
  const counted = unary ? countRight(state, token, positions) : state;
  return emit({ ...counted, expectOperand: true }, char);
}

function power(state: Scan, token: Token, positions: Positions): Scan {
  return emit({ ...countRight(state, token, positions), expectOperand: true }, token.text);
}

function literal(state: Scan, token: Token): Scan {
  return emit({ ...state, expectOperand: false }, token.text);
}

function passText(state: Scan, token: Token): Scan {
  return emit(state, token.text);
}

type Handler = (state: Scan, token: Token, positions: Positions) => Scan;

/** How each token kind is written inside a logical line; the record forces every kind to be handled. */
const LOGICAL_LINE: Readonly<Record<TokenKind, Handler>> = Object.freeze({
  newline: endOfLine,
  comment: blank,
  word,
  other: symbol,
  power,
  string: literal,
  spaces: passText,
  unterminated: passText,
  continuation: passText,
});

function inLogicalLine(state: Scan, token: Token, positions: Positions): Scan {
  return LOGICAL_LINE[token.kind](state, token, positions);
}

function advance(state: Scan, token: Token, next: Token | undefined, positions: Positions): Scan {
  if (state.error !== undefined) {
    return state;
  }
  return state.lineStart
    ? atLineStart(state, token, next, positions)
    : inLogicalLine(state, token, positions);
}

/** One pass over the tokens: emits the transformed text and stops at the first nesting or indent error. */
export function scanTokens(tokens: readonly Token[], positions: Positions): Scan {
  return tokens.reduce<Scan>(
    (state, token, index) => advance(state, token, tokens.at(index + 1), positions),
    INITIAL
  );
}

/** Adds the final newline when the source lacks one, then closes every open block at end of input. */
export function finishScan(state: Scan, source: string): Scan {
  if (state.error !== undefined) {
    return state;
  }
  const terminated = source === '' || source.endsWith('\n') ? state : emit(state, '\n');
  return insertMarkers(terminated, DEDENT.repeat(terminated.indents.length - 1));
}

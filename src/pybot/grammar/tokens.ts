export type TokenKind =
  | 'string'
  | 'unterminated'
  | 'comment'
  | 'continuation'
  | 'newline'
  | 'spaces'
  | 'power'
  | 'word'
  | 'other';

export interface Token {
  readonly kind: TokenKind;
  readonly text: string;
  readonly start: number;
}

/** The parts of a regex match the tokenizer reads, typed read-only. */
interface Matched extends Readonly<Record<number, string>> {
  readonly index: number;
  readonly groups?: Readonly<Record<string, string | undefined>>;
}

/** Alternatives are ordered so that an opening ''' never falls through to a one-quote string. */
function tokenSource(): string {
  return [
    String.raw`(?<triple>"""(?:\\[\s\S]|[\s\S])*?"""|'''(?:\\[\s\S]|[\s\S])*?''')`,
    String.raw`(?<open>"""[\s\S]*|'''[\s\S]*)`,
    String.raw`(?<quoted>"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*')`,
    String.raw`(?<unclosed>"(?:[^"\\\n]|\\[\s\S])*|'(?:[^'\\\n]|\\[\s\S])*)`,
    String.raw`(?<comment>#[^\n]*)`,
    String.raw`(?<continuation>\\\n)`,
    String.raw`(?<newline>\r?\n|\r)`,
    String.raw`(?<spaces> +)`,
    String.raw`(?<power>\*\*)`,
    String.raw`(?<word>\w+)`,
    String.raw`(?<other>[\s\S])`,
  ].join('|');
}

const GROUP_KINDS: Readonly<Record<string, TokenKind>> = Object.freeze({
  triple: 'string',
  open: 'unterminated',
  quoted: 'string',
  unclosed: 'unterminated',
  comment: 'comment',
  continuation: 'continuation',
  newline: 'newline',
  spaces: 'spaces',
  power: 'power',
  word: 'word',
  other: 'other',
});

function kindOf(groups: Matched['groups']): TokenKind {
  const name = Object.keys(GROUP_KINDS).find((key) => groups?.[key] !== undefined);
  return name === undefined ? 'other' : GROUP_KINDS[name];
}

/** Splits the source into lexical pieces. Every character lands in exactly one token. */
export function tokenize(source: string): readonly Token[] {
  return Array.from(source.matchAll(new RegExp(tokenSource(), 'g')), (match: Matched): Token => ({
    kind: kindOf(match.groups),
    text: match[0],
    start: match.index,
  }));
}

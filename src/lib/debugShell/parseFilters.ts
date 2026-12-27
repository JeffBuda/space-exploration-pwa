/** Reading the filter words of a list command: places, elements, flags, comparisons and plain text. */
import { matchTarget, type MatchCandidate, type MatchResult } from '../copilotMatch';
import { elementCandidates, listNames } from '../copilotTargetScope';
import { placeLabel } from '../copilotDebugPlaces';
import { numberAt, wordsText, type Word } from './tokens';
import { hasWord, matchWord } from './matchWord';
import { allSystemCandidates, findPlace } from './place';
import { noteCorrection, type ParseContext } from './parseContext';
import type { CompareOp, DebugFilter, Parsed } from './types';
import {
  COMPARE_PATTERN,
  ENDPOINT_MARKERS,
  FLAG_WORDS,
  NAME_MARKERS,
  NOUN_WORDS,
  PLACE_MARKERS,
  WITH_MARKERS,
} from './vocabulary';
import { lookup } from '../records';

interface Step {
  readonly filters: readonly DebugFilter[];
  readonly next: number;
}

type StepResult = Parsed<Step>;

const BOUNDARY_WORDS: ReadonlySet<string> = new Set([
  ...PLACE_MARKERS,
  ...WITH_MARKERS,
  ...NAME_MARKERS,
  ...Object.keys(ENDPOINT_MARKERS),
  'within',
  'where',
]);

const isBoundary = (word: Word): boolean =>
  BOUNDARY_WORDS.has(word.low) || hasWord(word.low, FLAG_WORDS) || COMPARE_PATTERN.test(word.low);

/** The words from `start` up to the next filter word: "Kepler 186" in "in Kepler 186 unscanned". */
function runFrom(
  words: readonly Word[],
  start: number
): { readonly text: string; readonly end: number } {
  let end = start;
  while (end < words.length && !isBoundary(words[end])) end++;
  return { text: wordsText(words.slice(start, end)), end };
}

const done = (filters: readonly DebugFilter[], next: number): StepResult => ({
  ok: true,
  value: { filters, next },
});

function ambiguousError(text: string, ids: readonly string[], ctx: ParseContext): string {
  return `“${text}” matches several places: ${listNames(ids.map((id) => placeLabel(ctx.state, id)))}. Say one of those ids.`;
}

function placeFilter(text: string, next: number, ctx: ParseContext): StepResult {
  const hit = findPlace(text, ctx.state);
  if (hit.kind === 'ambiguous') return { ok: false, error: ambiguousError(text, hit.ids, ctx) };
  if (hit.kind === 'none') return { ok: false, error: `No system or body matches “${text}”.` };
  if (hit.via === 'typo') noteCorrection(ctx, text, placeLabel(ctx.state, hit.id));
  return done([{ kind: 'place', id: hit.id }], next);
}

function endpointFilter(
  field: 'from' | 'to',
  text: string,
  next: number,
  ctx: ParseContext
): StepResult {
  const found = matchTarget(text, allSystemCandidates(ctx.state));
  if (found.status === 'none') return { ok: false, error: `No system matches “${text}”.` };
  if (found.status === 'ambiguous')
    return { ok: false, error: ambiguousError(text, found.values, ctx) };
  if (found.via === 'typo') noteCorrection(ctx, text, placeLabel(ctx.state, found.value));
  return done([{ kind: 'where', field, op: '=', value: found.value }], next);
}

function withFilter(words: readonly Word[], at: number, ctx: ParseContext): StepResult {
  const run = runFrom(words, at + 1);
  const first = words[at + 1];
  if (run.text === '' || run.end === at + 1 || hasWord(first.low, NOUN_WORDS))
    return done([], at + 1);
  const found = matchTarget(first.low, elementCandidates());
  if (found.status !== 'match') return { ok: false, error: `“${first.raw}” is not an element.` };
  if (found.via === 'typo') noteCorrection(ctx, first.raw, found.value);
  return done([{ kind: 'with', symbol: found.value }], at + 2);
}

function withinFilter(words: readonly Word[], at: number, ctx: ParseContext): StepResult {
  const hops = numberAt(words, at + 1);
  if (hops === null)
    return { ok: false, error: 'Within how many hops? Try "within 3 hops of sol".' };
  const afterHops = at + 1 + hops.length;
  const skip = /^(hops?|jumps?|lanes?)$/.test(words.at(afterHops)?.low ?? '') ? 1 : 0;
  const ofAt = afterHops + skip;
  const linker = /^(of|from)$/.test(words.at(ofAt)?.low ?? '') ? 1 : 0;
  const run = runFrom(words, ofAt + linker);
  const found = matchTarget(run.text, allSystemCandidates(ctx.state));
  if (found.status !== 'match')
    return { ok: false, error: `Within ${String(hops.value)} hops of what system?` };
  return done([{ kind: 'within', systemId: found.value, hops: hops.value }], run.end);
}

const SPOKEN_OPS: Readonly<Record<string, string>> = {
  over: '>',
  above: '>',
  under: '<',
  below: '<',
  equals: '=',
  is: '=',
  contains: '~',
};

const SPOKEN_PAIRS: Readonly<Record<string, string>> = {
  'greater than': '>',
  'more than': '>',
  'less than': '<',
};

/** A clause with its spoken comparisons ("over", "less than", "is") written as symbols. */
function spokenText(words: readonly Word[]): string {
  const out: string[] = [];
  for (let at = 0; at < words.length; at++) {
    const pair = lookup(SPOKEN_PAIRS, `${words[at].low} ${words.at(at + 1)?.low ?? ''}`);
    if (pair !== undefined) {
      out.push(pair);
      at++;
    } else {
      out.push(lookup(SPOKEN_OPS, words[at].low) ?? words[at].raw);
    }
  }
  return out.join(' ');
}

const COMPARE_OPS: Readonly<Record<string, CompareOp>> = {
  '=': '=',
  '!=': '!=',
  '>': '>',
  '<': '<',
  '>=': '>=',
  '<=': '<=',
  '~': '~',
};

const CLAUSE = /^([a-z][a-z0-9_]*)\s*(>=|<=|!=|=|>|<|~)(.*)$/i;

function parseClause(words: readonly Word[]): DebugFilter | null {
  const match = CLAUSE.exec(spokenText(words).trim());
  const op = match === null ? undefined : lookup(COMPARE_OPS, match[2]);
  const value = match?.[3].trim() ?? '';
  if (match === null || op === undefined || value === '') return null;
  return { kind: 'where', field: match[1].toLowerCase(), op, value };
}

/** The words of a `where`, cut into clauses at each "and". */
function clausesOf(words: readonly Word[]): readonly (readonly Word[])[] {
  const clauses: Word[][] = [[]];
  for (const word of words) {
    if (word.low === 'and') clauses.push([]);
    else clauses[clauses.length - 1].push(word);
  }
  return clauses;
}

/** `where pay>500 and hops<4` and the spoken forms of the same. */
export function parseWhere(words: readonly Word[]): Parsed<readonly DebugFilter[]> {
  const clauses = clausesOf(words);
  const filters = clauses.map(parseClause);
  const bad = clauses.find((_, index) => filters[index] === null);
  if (bad !== undefined)
    return { ok: false, error: `I can't read “${wordsText(bad)}”. Try a form like pay>500.` };
  return { ok: true, value: filters.filter((filter): filter is DebugFilter => filter !== null) };
}

type Pick =
  | { readonly kind: 'element'; readonly symbol: string }
  | { readonly kind: 'place'; readonly id: string };

const RANK: Readonly<Record<string, number>> = { exact: 0, prefix: 1, typo: 2 };

function rankOf(result: MatchResult<string>): number {
  return result.status === 'match' ? (lookup(RANK, result.via) ?? 3) : 3;
}

function candidatesOfBodies(ctx: ParseContext): MatchCandidate<string>[] {
  return Object.values(ctx.state.universeBodies)
    .flat()
    .map((body) => ({ value: body.id, keys: [body.id, body.name] }));
}

/** A word that is no filter word: an element, a system or a body name, else plain text. */
function bareWord(word: Word, ctx: ParseContext): Pick | null {
  const results: readonly [MatchResult<string>, 'element' | 'place'][] = [
    [matchTarget(word.low, elementCandidates()), 'element'],
    [matchTarget(word.low, allSystemCandidates(ctx.state)), 'place'],
    [matchTarget(word.low, candidatesOfBodies(ctx)), 'place'],
  ];
  const best = results.reduce((leader, next) =>
    rankOf(next[0]) < rankOf(leader[0]) ? next : leader
  );
  const [result, kind] = best;
  if (result.status !== 'match') return null;
  if (result.via === 'typo') noteCorrection(ctx, word.raw, result.value);
  return kind === 'element' ? { kind, symbol: result.value } : { kind, id: result.value };
}

function bareFilter(word: Word, next: number, ctx: ParseContext): StepResult {
  const flag = matchWord(word.low, FLAG_WORDS);
  if (flag !== null) {
    if (flag.meant !== null) noteCorrection(ctx, word.raw, flag.meant);
    return done([{ kind: 'flag', word: flag.meant ?? word.low, tests: flag.value }], next);
  }
  const named = word.low.length >= 2 ? bareWord(word, ctx) : null;
  if (named?.kind === 'element') return done([{ kind: 'with', symbol: named.symbol }], next);
  if (named?.kind === 'place') return done([{ kind: 'place', id: named.id }], next);
  return done([{ kind: 'text', text: word.low }], next);
}

function markerFilter(words: readonly Word[], at: number, ctx: ParseContext): StepResult | null {
  const low = words[at].low;
  if (low === 'where') {
    const where = parseWhere(words.slice(at + 1));
    return where.ok ? done(where.value, words.length) : where;
  }
  if (low === 'within') return withinFilter(words, at, ctx);
  if (WITH_MARKERS.has(low)) return withFilter(words, at, ctx);
  const endpoint = lookup(ENDPOINT_MARKERS, low);
  const run = runFrom(words, at + 1);
  if (run.text === '')
    return PLACE_MARKERS.has(low) || endpoint !== undefined || NAME_MARKERS.has(low)
      ? done([], at + 1)
      : null;
  if (endpoint !== undefined) return endpointFilter(endpoint, run.text, run.end, ctx);
  if (PLACE_MARKERS.has(low)) return placeFilter(run.text, run.end, ctx);
  if (NAME_MARKERS.has(low)) return done([{ kind: 'text', text: run.text.toLowerCase() }], run.end);
  return null;
}

function filterAt(words: readonly Word[], at: number, ctx: ParseContext): StepResult {
  const word = words[at];
  const marker = markerFilter(words, at, ctx);
  if (marker !== null) return marker;
  if (COMPARE_PATTERN.test(word.low)) {
    const clause = parseClause([word]);
    if (clause !== null) return done([clause], at + 1);
  }
  const flag = lookup(FLAG_WORDS, word.low);
  if (flag !== undefined) return done([{ kind: 'flag', word: word.low, tests: flag }], at + 1);
  return bareFilter(word, at + 1, ctx);
}

export function parseFilters(
  words: readonly Word[],
  ctx: ParseContext
): Parsed<readonly DebugFilter[]> {
  const filters: DebugFilter[] = [];
  let at = 0;
  while (at < words.length) {
    const step = filterAt(words, at, ctx);
    if (!step.ok) return step;
    filters.push(...step.value.filters);
    at = Math.max(step.value.next, at + 1);
  }
  return { ok: true, value: filters };
}

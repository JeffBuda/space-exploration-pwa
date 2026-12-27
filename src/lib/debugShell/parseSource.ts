/** Reading the first segment of a debug line: which command it is, which pieces it names, and the filters on them. */
import { matchTarget } from '../copilotMatch';
import { elementCandidates } from '../copilotTargetScope';
import { lookup } from '../records';
import { hasWord, matchWord } from './matchWord';
import { parseFilters } from './parseFilters';
import { done, noteCorrection, type FirstSegment, type ParseContext } from './parseContext';
import { parseStageWords } from './parseStages';
import { allSystemCandidates, resolveMoveTarget } from './place';
import { MAP_READERS } from './parseMap';
import { TOOL_READERS } from './parseTools';
import { WRITE_READERS } from './parseWrite';
import { isMoreThan, numberAt, wordsText, type Word } from './tokens';
import type { DebugFilter, DebugSource, NounId, Parsed } from './types';
import {
  COMPARE_PATTERN,
  EXPORT_LEADS,
  FILLER_WORDS,
  FLAG_WORDS,
  HELP_WORDS,
  NOUN_IMPLIED_FLAG,
  NOUN_WORDS,
  PLACE_MARKERS,
  SHARED_STAGE_WORDS,
  STAGE_WORDS,
  VERB_WORDS,
  WITH_MARKERS,
  WRITE_VERBS,
  type VerbId,
} from './vocabulary';

const MOVE_NOISE: ReadonlySet<string> = new Set([
  'player',
  'ship',
  'me',
  'my',
  'to',
  'the',
  'location',
  'position',
  'into',
]);

/** True when a line opens straight into an export: "note my title", "to note", "new note". */
function opensWithExport(words: readonly Word[]): boolean {
  const first = words.at(0);
  if (first === undefined) return false;
  if (first.low === 'note') return true;
  const second = words.at(1);
  return (
    EXPORT_LEADS.has(first.low) &&
    second !== undefined &&
    lookup(STAGE_WORDS, second.low) !== undefined
  );
}

/** Where the stage words start: the first stage word once the subject has been named. */
function stageStart(words: readonly Word[]): number {
  if (opensWithExport(words)) return 0;
  const lead = words.at(0);
  const leadVerb = lead === undefined ? undefined : lookup(VERB_WORDS, lead.low);
  if (leadVerb !== undefined && WRITE_VERBS.has(leadVerb)) return words.length;
  let named = false;
  for (const [index, word] of words.entries()) {
    if (index === 0 && lookup(VERB_WORDS, word.low) !== undefined) continue;
    const isStage = lookup(STAGE_WORDS, word.low) !== undefined && !isMoreThan(words, index);
    if (isStage && (named || !SHARED_STAGE_WORDS.has(word.low))) return index;
    if (!FILLER_WORDS.has(word.low)) named = true;
  }
  return words.length;
}

function moveSource(rest: readonly Word[], ctx: ParseContext): Parsed<FirstSegment> {
  const target = rest.filter((word, index) => !(MOVE_NOISE.has(word.low) && index < rest.length));
  const words = target.length === 0 ? [] : target;
  const first = words.at(0);
  if (first === undefined) return done({ kind: 'view' }, [{ op: 'move', row: null, dest: false }]);
  const number = numberAt(words, 0);
  if (number !== null && words.length === number.length) {
    return done({ kind: 'view' }, [{ op: 'move', row: number.value, dest: false }]);
  }
  if (/^(dest|destination)$/.test(first.low)) {
    return done({ kind: 'view' }, [{ op: 'move', row: null, dest: true }]);
  }
  const place = resolveMoveTarget(
    words.map((word) => word.low),
    ctx.state
  );
  return place.kind === 'place'
    ? done({ kind: 'move', placeId: place.id })
    : { ok: false, error: place.error };
}

function catSource(rest: readonly Word[]): Parsed<FirstSegment> {
  const first = rest.at(0);
  if (first === undefined) return done({ kind: 'view' }, [{ op: 'cat' }]);
  const noun = lookup(NOUN_WORDS, first.low);
  const ref = wordsText(noun === undefined ? rest : rest.slice(1));
  if (noun !== undefined && ref === '')
    return done({ kind: 'list', noun, filters: [] }, [{ op: 'cat' }]);
  return done({ kind: 'cat', noun: noun ?? null, ref });
}

/** True when the word is, exactly or by prefix, the name of an element or a system: it is not a misspelt command word. */
function namesSomething(word: Word, ctx: ParseContext): boolean {
  const known = [
    matchTarget(word.low, elementCandidates()),
    matchTarget(word.low, allSystemCandidates(ctx.state)),
  ];
  return known.some((found) => found.status === 'match' && found.via !== 'typo');
}

/** An unknown word that is really a misspelt noun ("colnies"), unless it names an element or a system. */
function misspeltNoun(words: readonly Word[], ctx: ParseContext): number {
  return words.findIndex(
    (word) =>
      word.low.length >= 4 &&
      !isKnown(word) &&
      !namesSomething(word, ctx) &&
      matchWord(word.low, NOUN_WORDS)?.meant != null
  );
}

function isKnown(word: Word): boolean {
  return (
    hasWord(word.low, NOUN_WORDS) ||
    hasWord(word.low, FLAG_WORDS) ||
    FILLER_WORDS.has(word.low) ||
    PLACE_MARKERS.has(word.low) ||
    WITH_MARKERS.has(word.low) ||
    COMPARE_PATTERN.test(word.low)
  );
}

interface NounPick {
  readonly noun: NounId;
  readonly rest: readonly Word[];
  readonly implied: readonly DebugFilter[];
}

function pickNoun(words: readonly Word[], ctx: ParseContext): NounPick | null {
  const indexes = words.flatMap((word, index) => (hasWord(word.low, NOUN_WORDS) ? [index] : []));
  const typo = indexes.length === 0 ? misspeltNoun(words, ctx) : -1;
  const at = indexes.at(-1) ?? (typo >= 0 ? typo : -1);
  if (at < 0) return null;
  const word = words[at];
  const hit = matchWord(word.low, NOUN_WORDS);
  if (hit === null) return null;
  if (hit.meant !== null) noteCorrection(ctx, word.raw, hit.meant);
  const flag = lookup(NOUN_IMPLIED_FLAG, hit.meant ?? word.low);
  const implied: readonly DebugFilter[] =
    flag === undefined ? [] : [{ kind: 'flag', word: word.low, tests: [flag] }];
  const rest = words.filter((each) => !hasWord(each.low, NOUN_WORDS) && each !== words[typo]);
  return { noun: hit.value, rest, implied };
}

function listSource(
  words: readonly Word[],
  verb: VerbId | null,
  ctx: ParseContext
): Parsed<FirstSegment> {
  const meaningful = words.filter((word) => !FILLER_WORDS.has(word.low));
  const pick = pickNoun(meaningful, ctx);
  if (pick === null) {
    const query = wordsText(meaningful);
    if (query !== '') return done({ kind: 'find', query });
    if (verb === 'find') return { ok: false, error: 'Find what? Try "debug find iron".' };
    if (verb === 'count') return done({ kind: 'view' }, [{ op: 'count' }]);
    return done({ kind: 'help', topic: verb === 'list' ? 'nouns' : '' });
  }
  const filters = parseFilters(pick.rest, ctx);
  if (!filters.ok) return filters;
  return done({ kind: 'list', noun: pick.noun, filters: [...pick.implied, ...filters.value] });
}

/** The verb a line opens with: exact, or a misspelling of one ("moov"), unless the word names an element, a system or another kind of word. */
function leadingVerb(first: Word, ctx: ParseContext): VerbId | null {
  const exact = lookup(VERB_WORDS, first.low);
  if (exact !== undefined) return exact;
  const taken = isKnown(first) || hasWord(first.low, STAGE_WORDS) || namesSomething(first, ctx);
  const hit = taken ? null : matchWord(first.low, VERB_WORDS);
  if (hit?.meant == null) return null;
  noteCorrection(ctx, first.raw, hit.meant);
  return hit.value;
}

function subjectSource(words: readonly Word[], ctx: ParseContext): Parsed<FirstSegment> {
  const first = words.at(0);
  if (first === undefined) return done({ kind: 'help', topic: '' });
  if (HELP_WORDS.has(first.low))
    return done({ kind: 'help', topic: wordsText(words.slice(1)).toLowerCase() });
  const pair = `${first.low} ${words.at(1)?.low ?? ''}`;
  if (pair === 'where is' || pair === 'where are') return listSource(words.slice(2), 'find', ctx);
  if (pair === 'how many') return withCount(listSource(words.slice(2), 'count', ctx));
  const verb = leadingVerb(first, ctx);
  const rest = verb === null ? words : words.slice(1);
  if (verb === 'move') return moveSource(rest, ctx);
  if (verb === 'cat') return catSource(rest);
  const writer =
    verb === null
      ? undefined
      : (lookup(WRITE_READERS, verb) ?? lookup(MAP_READERS, verb) ?? lookup(TOOL_READERS, verb));
  if (writer !== undefined) return writer(rest, ctx);
  const listed = listSource(rest, verb, ctx);
  return verb === 'count' ? withCount(listed) : listed;
}

function withCount(listed: Parsed<FirstSegment>): Parsed<FirstSegment> {
  return listed.ok ? done(listed.value.source, [...listed.value.stages, { op: 'count' }]) : listed;
}

/** The command and filters of the first segment, plus any stages that follow in the same breath ("top 3"). */
export function parseFirstSegment(words: readonly Word[], ctx: ParseContext): Parsed<FirstSegment> {
  const cut = stageStart(words);
  const stages =
    cut < words.length ? parseStageWords(words.slice(cut), ctx) : { ok: true as const, value: [] };
  if (!stages.ok) return stages;
  const head = subjectSource(words.slice(0, cut), ctx);
  if (!head.ok) return head;
  const bare = head.value.source.kind === 'help' && stages.value.length > 0;
  const source: DebugSource = bare ? { kind: 'view' } : head.value.source;
  return done(source, [...head.value.stages, ...stages.value]);
}

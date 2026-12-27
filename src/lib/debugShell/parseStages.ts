/** Reading the stages of a pipeline: head, tail, sort, fields, grep, page, cat, note, copy, move, dock. */
import { lookup } from '../records';
import { matchWord } from './matchWord';
import { parseWhere } from './parseFilters';
import { noteCorrection, type ParseContext } from './parseContext';
import { isMoreThan, numberAt, wordsText, type Word } from './tokens';
import type { DebugStage, Parsed } from './types';
import { EXPORT_LEADS, STAGE_WORDS, type StageId } from './vocabulary';

const DEFAULT_COUNT = 10;
const DESCENDING = new Set(['desc', 'descending', 'reverse', 'rev', 'down']);
const ASCENDING = new Set(['asc', 'ascending', 'up']);
const DEST_WORDS = new Set(['dest', 'destination', 'there', 'end', 'far']);

interface Chunk {
  readonly id: StageId | 'where';
  readonly typed: Word;
  readonly args: readonly Word[];
}

const isStageWord = (word: Word): boolean => lookup(STAGE_WORDS, word.low) !== undefined;

/** "to note" and "new note" read as "note": the lead word only introduces an export stage. */
function skipsExportLead(words: readonly Word[], at: number): boolean {
  const next = words.at(at + 1);
  return EXPORT_LEADS.has(words[at].low) && next !== undefined && isStageWord(next);
}

/** The first word names the stage; the words up to the next stage word are its arguments. */
function chunksOf(words: readonly Word[], ctx: ParseContext): Parsed<readonly Chunk[]> {
  const chunks: Chunk[] = [];
  let at = 0;
  while (at < words.length) {
    if (skipsExportLead(words, at)) {
      at++;
      continue;
    }
    const typed = words[at];
    const id = typed.low === 'where' ? 'where' : matchWord(typed.low, STAGE_WORDS);
    if (id === null)
      return {
        ok: false,
        error: `I don't know the stage “${typed.raw}”. Stages: head, tail, sort, count, fields, grep, page, more, prev, cat, note, copy, move, dock, rm.`,
      };
    if (typeof id !== 'string') noteCorrection(ctx, typed.raw, id.meant ?? typed.low);
    let end = at + 1;
    while (end < words.length && (isMoreThan(words, end) || !isStageWord(words[end]))) end++;
    const chosen = typeof id === 'string' ? id : id.value;
    const args = words.slice(at + 1, end);
    const before = chunks.at(-1)?.id;
    const pageWord =
      chosen === 'page' && args.length === 0 && (before === 'more' || before === 'prev');
    if (!pageWord) chunks.push({ id: chosen, typed, args });
    at = end;
  }
  return { ok: true, value: chunks };
}

function countOf(args: readonly Word[]): number {
  return numberAt(args, 0)?.value ?? DEFAULT_COUNT;
}

function sortStage(args: readonly Word[]): DebugStage {
  const desc = args.some((word) => DESCENDING.has(word.low));
  const field = args.find(
    (word) => !DESCENDING.has(word.low) && !ASCENDING.has(word.low) && word.low !== 'by'
  );
  return { op: 'sort', field: field?.low ?? null, desc };
}

function moveStage(args: readonly Word[]): Parsed<DebugStage> {
  const dest = args.some((word) => DEST_WORDS.has(word.low));
  const row =
    args.map((_, index) => numberAt(args, index)).find((found) => found !== null)?.value ?? null;
  const stray = args.filter(
    (word) =>
      !DEST_WORDS.has(word.low) &&
      numberAt([word], 0) === null &&
      !/^(to|the|row|number|no)$/.test(word.low)
  );
  if (stray.length > 0) {
    return {
      ok: false,
      error: `“move” takes a row number or “dest”, not “${wordsText(stray)}”. Say "debug move <place>" to go to a named place.`,
    };
  }
  return { ok: true, value: { op: 'move', row, dest } };
}

function fieldsStage(args: readonly Word[]): DebugStage {
  const names = args.map((word) => word.low).filter((name) => name !== 'and');
  const all = names.length === 0 || names.includes('all');
  return { op: 'fields', fields: all ? [] : names };
}

function grepStage(args: readonly Word[]): Parsed<DebugStage> {
  if (args.length === 0) return { ok: false, error: 'Grep what? Try "grep gold".' };
  return {
    ok: true,
    value: { op: 'filter', filter: { kind: 'text', text: wordsText(args).toLowerCase() } },
  };
}

function pageStage(args: readonly Word[]): Parsed<DebugStage> {
  const page = numberAt(args, 0);
  if (page === null) return { ok: false, error: 'Which page? Try "page 2".' };
  return { ok: true, value: { op: 'page', page: page.value } };
}

function whereStage(args: readonly Word[]): Parsed<DebugStage> {
  const where = parseWhere(args);
  if (!where.ok) return where;
  const first = where.value.at(0);
  if (first === undefined) return { ok: false, error: 'Where what? Try "where pay>500".' };
  return { ok: true, value: { op: 'filter', filter: first } };
}

function stageFrom(chunk: Chunk): Parsed<DebugStage> {
  const { args } = chunk;
  switch (chunk.id) {
    case 'head':
    case 'tail':
      return { ok: true, value: { op: chunk.id, n: countOf(args) } };
    case 'sort':
      return { ok: true, value: sortStage(args) };
    case 'fields':
      return { ok: true, value: fieldsStage(args) };
    case 'grep':
      return grepStage(args);
    case 'where':
      return whereStage(args);
    case 'page':
      return pageStage(args);
    case 'note':
      return { ok: true, value: { op: 'note', title: args.length === 0 ? null : wordsText(args) } };
    case 'move':
      return moveStage(args);
    case 'reverse':
    case 'count':
    case 'more':
    case 'prev':
    case 'cat':
    case 'copy':
    case 'dock':
    case 'rm':
      return { ok: true, value: { op: chunk.id } };
  }
}

/** Every `where a and b` clause after the first becomes its own filter stage. */
function expand(chunk: Chunk): Parsed<readonly DebugStage[]> {
  if (chunk.id !== 'where') {
    const stage = stageFrom(chunk);
    return stage.ok ? { ok: true, value: [stage.value] } : stage;
  }
  const where = parseWhere(chunk.args);
  if (!where.ok) return where;
  if (where.value.length === 0) return { ok: false, error: 'Where what? Try "where pay>500".' };
  return { ok: true, value: where.value.map((filter) => ({ op: 'filter', filter })) };
}

/** The stages a run of words names, such as `top 3 sort pay` or `note my title`. */
export function parseStageWords(
  words: readonly Word[],
  ctx: ParseContext
): Parsed<readonly DebugStage[]> {
  const chunks = chunksOf(words, ctx);
  if (!chunks.ok) return chunks;
  const stages: DebugStage[] = [];
  for (const chunk of chunks.value) {
    const parsed = expand(chunk);
    if (!parsed.ok) return parsed;
    stages.push(...parsed.value);
  }
  return { ok: true, value: stages };
}

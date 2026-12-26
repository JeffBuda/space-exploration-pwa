import { reprValue } from './repr';
import { typeName, type Value } from './values';

/** One metered charge of a run: where it was made, what it was for, what it cost and what an expression produced. */
export interface InstructionRecord {
  /** 1-based order of the charge within the run. */
  readonly seq: number;
  readonly line: number;
  readonly col: number;
  /** The node kind (`Call`, `BinOp`, `If`) or the label of an extra charge (`enter main`, `query route_cost`). */
  readonly kind: string;
  /** Instructions this charge cost. */
  readonly cost: number;
  /** Instructions spent so far in the run, this charge included. */
  readonly total: number;
  /** The value an expression produced, cut to `MAX_RESULT_CHARS`. Absent for statements, extra charges and faults. */
  readonly result?: string;
}

/** The part of a record that is known when the charge is made. */
export type ChargeFacts = Omit<InstructionRecord, 'seq' | 'result'>;

interface ResultNote {
  readonly seq: number;
  readonly text: string;
}

/** A persistent list in chunks, newest chunk first: an append copies at most `CHUNK_SIZE` items and never mutates. */
interface Chunks<T> {
  readonly older: Chunks<T> | null;
  readonly items: readonly T[];
}

/** The trace while a run is going (`VmState.trace`); `finishTrace` turns it into records when the run ends. */
export interface TraceLog {
  readonly count: number;
  readonly charges: Chunks<InstructionRecord> | null;
  readonly results: Chunks<ResultNote> | null;
}

const CHUNK_SIZE = 64;
/** Longest result text kept per record; a longer one ends in `...`. */
export const MAX_RESULT_CHARS = 80;
/** A collection with more items than this is shown by its size, so tracing never walks a big list. */
const LARGE_COLLECTION = 16;

export const EMPTY_TRACE: TraceLog = Object.freeze({ count: 0, charges: null, results: null });

function append<T>(chunks: Chunks<T> | null, item: T): Chunks<T> {
  return chunks !== null && chunks.items.length < CHUNK_SIZE
    ? { older: chunks.older, items: [...chunks.items, item] }
    : { older: chunks, items: [item] };
}

function flatten<T>(chunks: Chunks<T> | null): readonly T[] {
  return chunks === null ? [] : [...flatten(chunks.older), ...chunks.items];
}

/** Adds the charge just made; its `seq` is the next number in the run. */
export function appendCharge(trace: TraceLog, facts: ChargeFacts): TraceLog {
  const seq = trace.count + 1;
  return { ...trace, count: seq, charges: append(trace.charges, { ...facts, seq }) };
}

/** Notes the value that the expression charged as `seq` produced. */
export function appendResult(trace: TraceLog, seq: number, value: Value): TraceLog {
  return { ...trace, results: append(trace.results, { seq, text: resultText(value) }) };
}

function collectionSize(value: Value): number {
  if (value.type === 'list' || value.type === 'tuple' || value.type === 'iterator') {
    return value.items.length;
  }
  return value.type === 'dict' || value.type === 'view' ? value.entries.size : 0;
}

/** The value as Python would print it, or its type and size when it is a big collection or has no printed form. */
export function resultText(value: Value): string {
  const size = collectionSize(value);
  const text =
    size > LARGE_COLLECTION
      ? `<${typeName(value)} of ${String(size)}>`
      : (reprValue(value) ?? `<${typeName(value)}>`);
  return text.length > MAX_RESULT_CHARS ? `${text.slice(0, MAX_RESULT_CHARS)}...` : text;
}

/** The run's records in the order the charges were made, each with the result its expression noted. */
export function finishTrace(trace: TraceLog | undefined): readonly InstructionRecord[] {
  if (trace === undefined) {
    return [];
  }
  const texts = new Map(
    flatten(trace.results).map((note): readonly [number, string] => [note.seq, note.text])
  );
  return flatten(trace.charges).map((record) => {
    const result = texts.get(record.seq);
    return result === undefined ? record : { ...record, result };
  });
}

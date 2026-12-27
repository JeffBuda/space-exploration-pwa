/**
 * The debug shell's shared shapes: one record per game piece, the parsed pipeline, and the result
 * buffer the chat keeps so `more`, `note` and `copy` never re-run a command.
 */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';

export type FieldValue = string | number | boolean;

export type NounId =
  | 'systems'
  | 'lanes'
  | 'bodies'
  | 'elements'
  | 'ports'
  | 'colonies'
  | 'contracts'
  | 'probes'
  | 'freighters'
  | 'fleet'
  | 'pirates'
  | 'notes'
  | 'loans'
  | 'ledger'
  | 'goals';

/** One game piece as the shell sees it. Every field is already text or a number, so stages can compare and print without the engine. */
export interface DebugRow {
  readonly id: string;
  readonly name: string;
  readonly fields: Readonly<Record<string, FieldValue>>;
  /** Where `move` goes: a system id, or a body id to enter its orbit. */
  readonly place?: string;
  /** Where `move dest` goes: the far end of a lane, a contract or a flight. */
  readonly destPlace?: string;
  /** Every system the row touches; the `in` and `within` filters read it. */
  readonly systems?: readonly string[];
  /** Element symbols the row holds; the `with` filter reads it. */
  readonly elements?: readonly string[];
  /** Extra lines `cat` prints after the fields (a note's text, a port's quotes). */
  readonly detail?: readonly string[];
}

export type CompareOp = '=' | '!=' | '>' | '<' | '>=' | '<=' | '~';

export type DebugFilter =
  | { readonly kind: 'flag'; readonly word: string; readonly tests: readonly FlagTest[] }
  | { readonly kind: 'place'; readonly id: string }
  | { readonly kind: 'with'; readonly symbol: string }
  | { readonly kind: 'within'; readonly systemId: string; readonly hops: number }
  | {
      readonly kind: 'where';
      readonly field: string;
      readonly op: CompareOp;
      readonly value: string;
    }
  | { readonly kind: 'text'; readonly text: string };

export interface FlagTest {
  readonly field: string;
  readonly value: FieldValue;
}

export type DebugStage =
  | { readonly op: 'head'; readonly n: number }
  | { readonly op: 'tail'; readonly n: number }
  | { readonly op: 'sort'; readonly field: string | null; readonly desc: boolean }
  | { readonly op: 'reverse' }
  | { readonly op: 'count' }
  | { readonly op: 'fields'; readonly fields: readonly string[] }
  | { readonly op: 'filter'; readonly filter: DebugFilter }
  | { readonly op: 'page'; readonly page: number }
  | { readonly op: 'more' }
  | { readonly op: 'prev' }
  | { readonly op: 'cat' }
  | { readonly op: 'note'; readonly title: string | null }
  | { readonly op: 'copy' }
  | { readonly op: 'move'; readonly row: number | null; readonly dest: boolean }
  | { readonly op: 'dock' };

export type DebugSource =
  | { readonly kind: 'help'; readonly topic: string }
  | { readonly kind: 'list'; readonly noun: NounId; readonly filters: readonly DebugFilter[] }
  | { readonly kind: 'cat'; readonly noun: NounId | null; readonly ref: string }
  | { readonly kind: 'find'; readonly query: string }
  | { readonly kind: 'view' }
  | { readonly kind: 'move'; readonly placeId: string };

export interface DebugPipeline {
  readonly source: DebugSource;
  readonly stages: readonly DebugStage[];
}

/** A word the parser fixed: shown to the player, and the reason a write stops to ask. */
export interface Correction {
  readonly typed: string;
  readonly meant: string;
}

export interface ParsedDebug {
  readonly pipeline: DebugPipeline;
  readonly corrections: readonly Correction[];
}

export type Parsed<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

export type ViewLayout = 'list' | 'record';

/** The last result of the chat: every row after the stages ran, and which page is showing. */
export interface DebugView {
  /** What one row is called, for the header: "colony" and "colonies". */
  readonly label: { readonly one: string; readonly many: string };
  readonly layout: ViewLayout;
  readonly rows: readonly DebugRow[];
  /** The fields printed after the id and name; empty means all of them. */
  readonly columns: readonly string[];
  readonly header: string | null;
  /** True for a one-line answer (a count): shown as it is, with no header or footer. */
  readonly bare?: boolean;
  readonly page: number;
  /** The line the player typed, for the export header. */
  readonly source: string;
}

export interface DebugRunInput {
  readonly state: GameState;
  /** The result the chat holds open, which a line like "more" or "then note" continues. */
  readonly view: DebugView | null;
  readonly nowMs: number;
}

/** The debug shell as the chat sees it: one function from a typed line to what to say and do. */
export interface DebugShellPort {
  readonly run: (line: string, input: DebugRunInput) => DebugOutcome;
}

export interface DebugOutcome {
  readonly text: string;
  readonly view: DebugView | null;
  readonly actions: readonly GameAction[];
  readonly copyText: string | null;
  readonly blocked: string | null;
}

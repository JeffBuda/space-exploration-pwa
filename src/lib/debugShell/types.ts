/**
 * The debug shell's shared shapes: one record per game piece, the parsed pipeline, and the result
 * buffer the chat keeps so `more`, `note` and `copy` never re-run a command.
 */
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { DebugHostData, DebugHostEffect } from './hostTypes';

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
  | { readonly op: 'dock' }
  | { readonly op: 'rm' };

export type DebugSource =
  | { readonly kind: 'help'; readonly topic: string }
  | { readonly kind: 'list'; readonly noun: NounId; readonly filters: readonly DebugFilter[] }
  | { readonly kind: 'cat'; readonly noun: NounId | null; readonly ref: string }
  | { readonly kind: 'find'; readonly query: string }
  | { readonly kind: 'view' }
  | { readonly kind: 'move'; readonly placeId: string }
  | { readonly kind: 'write'; readonly write: WriteCommand }
  | { readonly kind: 'path'; readonly from: string; readonly to: string }
  | { readonly kind: 'neighbors'; readonly system: string }
  | { readonly kind: 'check' }
  | { readonly kind: 'map'; readonly center: string; readonly hops: number }
  | { readonly kind: 'state'; readonly path: readonly PathSegment[] }
  | { readonly kind: 'diff' }
  | { readonly kind: 'log'; readonly which: LogWhich }
  | { readonly kind: 'snapshots' }
  | { readonly kind: 'report' }
  | { readonly kind: 'device' }
  | { readonly kind: 'seed' };

/** One step into the game state: a field name, or an index into a list. */
export type PathSegment = string | number;

/** Which lines `debug log` shows: the Debug log's categories, or the engine's action log. */
export type LogWhich = 'all' | 'voice' | 'starbot' | 'ui' | 'other' | 'actions';

/** The pieces a tester can take away: a colony (by body), a freighter, a launched probe, or the pirate on a lane. */
export type RemovalKind = 'colony' | 'freighter' | 'probe' | 'pirate';

export interface RemovalTarget {
  readonly kind: RemovalKind;
  readonly id: string;
}

/** What a tester sets: the balance, the energy, or the credit floor that ends the run. */
export type SettingId = 'credits' | 'energy' | 'bankruptcy';

/** A line that changes the game itself, as read from the words. Places stay as text until the run resolves them against the sector. */
export type WriteCommand =
  | { readonly cmd: 'colony'; readonly body: string; readonly sharePct: number | null }
  | {
      readonly cmd: 'freighter';
      readonly home: string;
      readonly away: string;
      readonly hacked: boolean;
    }
  | {
      readonly cmd: 'probe';
      readonly count: number;
      readonly tier: ProbeTierId;
      readonly system: string;
      readonly bearing: ProbeDirection | null;
    }
  | { readonly cmd: 'pirate'; readonly lane: string }
  | { readonly cmd: 'remove'; readonly ref: string; readonly noun: NounId | null }
  | { readonly cmd: 'removeIds'; readonly targets: readonly RemovalTarget[] }
  | { readonly cmd: 'set'; readonly setting: SettingId; readonly value: number | 'max' }
  | { readonly cmd: 'skip'; readonly seconds: number }
  | { readonly cmd: 'reveal'; readonly systemId: string | null; readonly scan: boolean }
  | { readonly cmd: 'newRun'; readonly seed: string }
  | { readonly cmd: 'snapshot'; readonly op: 'save' | 'load' | 'rm'; readonly name: string };

/** What a line that changes the game did: the actions to dispatch, the state they lead to, and the piece it made, when it made one. */
export interface WriteDone {
  readonly actions: readonly GameAction[];
  readonly next: GameState;
  readonly text: string;
  /** The new piece as a one-row result, so `then note` or `then move` can continue from it. */
  readonly view: DebugView | null;
  /** What the host must do once the actions are dispatched. */
  readonly effect?: DebugHostEffect;
}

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

export type ViewLayout = 'list' | 'record' | 'tree';

/** The last result of the chat: every row after the stages ran, and which page is showing. */
export interface DebugView {
  /** What one row is called, for the header: "colony" and "colonies". */
  readonly label: { readonly one: string; readonly many: string };
  readonly layout: ViewLayout;
  readonly rows: readonly DebugRow[];
  /** The fields printed after the id and name; empty means all of them. */
  readonly columns: readonly string[];
  readonly header: string | null;
  /** The kind of piece the rows are, when every row is one kind; `rm` needs it. */
  readonly noun?: NounId;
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
  /** True only when the player said yes to the exact line this run replays, so an `rm` may go ahead. */
  readonly confirmed?: boolean;
  /** The app's side of the tools (logs, device, snapshots); null where there is no app around the shell. */
  readonly host?: DebugHostData | null;
  /** The last lines of the chat, newest last, for `debug report`. */
  readonly chat?: readonly string[];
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
  /** Set when the line removes something: the explicit line to run once the player agrees, and what to ask. */
  readonly confirm: { readonly line: string; readonly summary: string } | null;
  /** Set when the line saves, restores or deletes a snapshot: the host does it. */
  readonly effect: DebugHostEffect | null;
}

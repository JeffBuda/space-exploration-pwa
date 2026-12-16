import type { SemanticIntentId } from '@/lib/copilotIntentCatalog';
import type { ReferenceScenario } from './referenceStates';

export type ReferenceGroup =
  | 'Ship and chat'
  | 'Lists'
  | 'Map and route'
  | 'Flight'
  | 'Surface and mining'
  | 'Port and trading'
  | 'Probes'
  | 'AutoBot'
  | 'Contracts'
  | 'Inspection'
  | 'Questions and advice'
  | 'Conversation';

/** How the line runs once the planner accepts it. `chat-only` lines never reach the planner. */
export type ReferencePolicy =
  'read-only' | 'execute-without-confirmation' | 'requires-confirmation' | 'chat-only';

export interface ReferenceEntry {
  readonly group: ReferenceGroup;
  /** What the player means, as a short heading. */
  readonly name: string;
  /** What StarBot does with it. */
  readonly result: string;
  /** The command every phrase parses to (a partial match), or `null` for a chat-only line. */
  readonly expects: Readonly<Record<string, unknown>> | null;
  readonly policy: ReferencePolicy;
  /** The engine action types the command dispatches in `scenario`. Empty for a read. */
  readonly engine?: readonly string[];
  /** The catalog intent the phrase belongs to, when it has one. */
  readonly intentId?: SemanticIntentId;
  /** Text the reply to every phrase must contain. */
  readonly replyIncludes: string;
  /** A line sent first, so a phrase such as "yes" has a proposal to answer. */
  readonly after?: string;
  /** The situation the phrase is tried in. Defaults to `base`: the hub of the test sector. */
  readonly scenario?: ReferenceScenario;
  /** `inputs[0]` is the canonical phrase; every other phrase must give the same result. */
  readonly inputs: readonly string[];
}

/** A phrase the catalog or a player may expect to work, which StarBot does not understand yet. */
export interface UnsupportedPhrase {
  readonly input: string;
  readonly scenario: ReferenceScenario;
  readonly why: string;
}

import type { SemanticIntentId } from '@/lib/copilotIntentCatalog';

export type ReferenceScenario =
  | 'base'
  | 'routed'
  | 'orbiting'
  | 'colony'
  | 'landed'
  | 'market'
  | 'port'
  | 'install'
  | 'pirate'
  | 'board'
  | 'delivery'
  | 'drained'
  | 'unscanned'
  | 'landing'
  | 'held_result'
  | 'flying'
  | 'probe_fleet'
  | 'hawking'
  | 'endgame_victory'
  | 'saved_route'
  | 'ambush_run'
  | 'travelled'
  | 'pybot_active'
  | 'pybot_paused'
  | 'bank'
  | 'borrowed'
  | 'hackBot'
  | 'hackedBot'
  | 'faultedBot'
  | 'pausedBot';

export type ReferenceGroup =
  | 'Ship and chat'
  | 'Lists'
  | 'Map and route'
  | 'Flight'
  | 'Surface and mining'
  | 'Hacked bots'
  | 'Debug'
  | 'Port and trading'
  | 'Probes'
  | 'AutoPylot'
  | 'Contracts'
  | 'Inspection'
  | 'Questions and advice'
  | 'Conversation';

/** How the line runs once the planner accepts it. `chat-only` lines never reach the planner. */
export type ReferencePolicy =
  'read-only' | 'execute-without-confirmation' | 'requires-confirmation' | 'chat-only';

export interface ReferenceEntry {
  readonly group: ReferenceGroup;
  readonly name: string;
  readonly result: string;
  readonly expects: Readonly<Record<string, unknown>> | null;
  readonly policy: ReferencePolicy;
  readonly engine?: readonly string[];
  readonly intentId?: SemanticIntentId;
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

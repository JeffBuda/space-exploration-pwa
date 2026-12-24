import type { PyBotJsonObject } from './pybot.types';

export type HackBotStatus = 'ACTIVE' | 'IDLE' | 'FAULT';

export type HackBotArchetype = 'arbitrage' | 'courier' | 'hauler';

/** Where a freighter's trades settle: its own unlimited account, a skim to the player, or the player's account. */
export type HackBotSettlement = 'dummy' | 'skim' | 'player';

export interface HackBotFaultDump {
  /** The script line that faulted; `0` when the engine refused a command that is not tied to a line. */
  readonly line: number;
  readonly trace: string;
  readonly memorySnapshot: unknown;
  readonly capturedAtMs: number;
}

/** What a freighter holds: one commodity at a time, and what its units cost. */
export interface HackBotCargo {
  readonly symbol: string;
  readonly qty: number;
  /** Credits paid for the units held; the basis a skim profit is measured from. */
  readonly costCredits: number;
}

/** A flight under way: the freighter docks at `toNodeId` once game time reaches `arriveAtSeconds`. */
export interface HackBotLeg {
  readonly toNodeId: string;
  readonly arriveAtSeconds: number;
}

export interface HackBotRecord {
  readonly id: string;
  readonly name: string;
  readonly archetype: HackBotArchetype;
  /** Position in the canonical turn order: bots take their turns in `seqId` order. */
  readonly seqId: number;
  readonly homePortId: string;
  readonly awayPortId: string;
  readonly symbol: string;
  /** Shown to the player, e.g. `ACCT-ABC-904`. */
  readonly dummyAccountLabel: string;
  /** Units bought per trip; with the route fields it regenerates the default script, so that is never stored. */
  readonly batchQty: number;
  /** The player's script, kept only while it differs from the generated default. */
  readonly armedScriptSource?: string;
  readonly hijacked: boolean;
  readonly status: HackBotStatus;
  readonly settlement: HackBotSettlement;
  readonly memory: PyBotJsonObject;
  readonly lastFaultDump?: HackBotFaultDump;
  /** Breach rolls made against this bot; salts the next roll so a miss can be retried. Absent reads as 0. */
  readonly breachAttempts?: number;
  /** One loop of the freighter's route as node ids in travel order; the last node links back to the first. */
  readonly route: readonly string[];
  /** The node it is docked at, or the node it left while `leg` is set. */
  readonly nodeId: string;
  readonly leg: HackBotLeg | null;
  readonly cargo: HackBotCargo | null;
  /** Game time its script runs next, while it is docked. */
  readonly nextTurnAtSeconds: number;
  /** Script runs so far; scopes the next run's random stream. */
  readonly turnsRun: number;
  /** Credits the bot has earned for the player, net of what the player paid. Absent reads as 0. */
  readonly earnedCredits?: number;
}

/** A freighter with the node it is docked at, or `null` while it is on a lane. */
export interface LocatedHackBot extends HackBotRecord {
  readonly locationNodeId: string | null;
  /** The generated script `Restore Default` re-arms. */
  readonly defaultScriptSource: string;
  /** The script the bot runs: the player's override, else the default. */
  readonly armedScriptSource: string;
}

/** A hacked freighter that has stopped on a fault: what the Log needs to say why. */
export interface HackBotFaultSummary {
  readonly id: string;
  readonly name: string;
  readonly line: number;
  readonly trace: string;
}

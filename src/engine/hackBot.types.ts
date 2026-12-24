export type HackBotStatus = 'ACTIVE' | 'IDLE' | 'FAULT';

export type HackBotArchetype = 'arbitrage' | 'courier' | 'hauler';

export interface HackBotFaultDump {
  readonly line: number;
  readonly trace: string;
  readonly memorySnapshot: unknown;
  readonly capturedAtMs: number;
}

/** `NPC_DUMMY` is internal bookkeeping and never appears in UI copy. */
export type HackBotAccountId = 'NPC_DUMMY' | 'PLAYER_PRIMARY';

export interface HackBotRecord {
  readonly id: string;
  readonly name: string;
  readonly archetype: HackBotArchetype;
  readonly homePortId: string;
  readonly awayPortId: string;
  readonly symbol: string;
  /** Shown to the player, e.g. `ACCT-ABC-904`. */
  readonly dummyAccountLabel: string;
  readonly defaultScriptSource: string;
  readonly armedScriptSource: string;
  readonly hijacked: boolean;
  readonly status: HackBotStatus;
  readonly memory: Readonly<Record<string, unknown>>;
  readonly lastFaultDump?: HackBotFaultDump;
  /** Breach rolls made against this bot; salts the next roll so a miss can be retried. Absent reads as 0. */
  readonly breachAttempts?: number;
  /** One loop of the freighter's route as node ids in travel order; the last node links back to the first. */
  readonly route: readonly string[];
  /** Where the freighter is on its loop at elapsed time zero, in game seconds. */
  readonly phaseSeconds: number;
}

/** A freighter with the node it is docked at, or `null` while it is on a lane. */
export interface LocatedHackBot extends HackBotRecord {
  readonly locationNodeId: string | null;
}

/** Shared types for the Log tab's formatting modules. */
import type { LogContext } from '@/lib/logStorage';
import type { MinigameLogText } from '@/engine/minigames/outcome.types';

/** What a Log line is about; the Log tab's filter dropdown chooses among these. */
export type LogCategory =
  | 'travel'
  | 'mining'
  | 'trade'
  | 'contracts'
  | 'pirates'
  | 'exploration'
  | 'probe'
  | 'autopylot'
  | 'system';

export const LOG_CATEGORY_LABELS: Readonly<Record<LogCategory, string>> = {
  travel: 'Travel',
  mining: 'Mining',
  trade: 'Trade',
  contracts: 'Contracts',
  pirates: 'Pirates',
  exploration: 'Exploration',
  probe: 'Probe',
  autopylot: 'AutoPylot',
  system: 'System',
};

/** Resolves engine ids to the names the player sees. */
export interface LogNames {
  system: (systemId: string) => string;
  body: (bodyId: string) => string;
  /** A lane id (`a--b`) as "A–B". */
  lane: (edgeId: string) => string;
  /** A probe id as its explorer name (`Aldrin-1`), or undefined when the id is not a probe's. */
  probe?: (probeId: string) => string | undefined;
  /** The Log lines of the game of `kind`, when its def declares them. */
  minigameLog?: (kind: string) => MinigameLogText | undefined;
}

export interface RawLogEntry {
  seq?: number;
  stateDiff?: Partial<Record<string, { prev: unknown; next: unknown }>>;
  context?: LogContext;
  timestampMs: number;
  fromPhase: string;
  toPhase: string;
  action: { type: string; payload?: Record<string, unknown> } | undefined;
}

export interface LogEntry {
  timestamp: number;
  /** Pretty phase change, e.g. "Warp → Star System". */
  phase: string;
  message: string;
  category: LogCategory;
  /** What within the category the line is about: the explorer names of the probes it concerns. */
  subcategories?: readonly string[];
}

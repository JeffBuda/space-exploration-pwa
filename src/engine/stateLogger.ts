/**
 * stateLogger.ts — Pure functional higher-order state-transition logger.
 *
 * Wraps `gameReducer` to emit a `StateTransitionLogEntry` for every discrete
 * player/system action while suppressing steady-state `TICK_*` ticks.
 *
 * Zero imports from react, react-dom, vaul, lucide-react, window, document,
 * indexedDB, `Date.now()`, or `Math.random()`. `clock` and `onEntry` are
 * injected explicitly so `src/engine/` remains 100% pure and unit-testable.
 *
 * Zero state mutation: copy-on-write only.
 */
import type { GameAction, GameState, GamePhase } from './gameStateMachine.types';

export interface StateTransitionLogEntry {
  seq: number;
  timestampMs: number;
  action: GameAction;
  fromPhase: GamePhase;
  toPhase: GamePhase;
  stateDiff: Record<string, { prev: unknown; next: unknown }>;
  executionTimeMs?: number;
}

export interface StateLoggerOptions {
  clock: () => number;
  onEntry: (entry: StateTransitionLogEntry) => void;
  executionTimer?: () => number;
}

const TICK_PREFIX = 'TICK';

// Keys whose change marks a discrete state milestone worth logging even for a
// TICK_* action that does not change gamePhase.
const MILESTONE_KEYS: ReadonlyArray<keyof GameState> = [
  'cargo',
  'discoveredElementIds',
  'scannedBodyIds',
  'miningElement',
  'currentLocationId',
  'recentExpiredContracts',
  // Unmanned probes: a system reached / scanned by a probe, and a probe losing contact.
  'revealedNodeIds',
  'scannedSystemIds',
  'latestRetiredProbeNotice',
];

function isEqual(a: unknown, b: unknown): boolean {
  // Copy-on-write reducers keep untouched slices referentially identical, so the
  // identity check skips serialising the (large) universe slices on every action.
  if (a === b) return true;
  return JSON.stringify(a) === JSON.stringify(b);
}

function summarizeValue(key: string, value: unknown): unknown {
  if (key === 'cargo' || key === 'routeSlots') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    const units = keys.reduce((sum, k) => sum + (Number(record[k]) || 0), 0);
    return { units, keys };
  }
  if (key === 'discoveredElementIds' || key === 'scannedBodyIds' || key === 'activeRoute') {
    if (!Array.isArray(value)) return value;
    return { count: value.length, items: value };
  }
  return value;
}

function computeStateDiff(
  prev: GameState,
  next: GameState
): Record<string, { prev: unknown; next: unknown }> {
  const diff: Record<string, { prev: unknown; next: unknown }> = {};
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const key of keys) {
    const p = (prev as unknown as Record<string, unknown>)[key];
    const n = (next as unknown as Record<string, unknown>)[key];
    if (isEqual(p, n)) continue;
    diff[key] = { prev: summarizeValue(key, p), next: summarizeValue(key, n) };
  }
  return diff;
}

function hasMilestoneDiff(prev: GameState, next: GameState): boolean {
  return MILESTONE_KEYS.some((key) => !isEqual(prev[key], next[key]));
}

function shouldLogTick(prev: GameState, next: GameState): boolean {
  if (prev.gamePhase !== next.gamePhase) return true;
  return hasMilestoneDiff(prev, next);
}

/**
 * Higher-order reducer: wraps `reducer` so every dispatched action that should
 * be logged emits a `StateTransitionLogEntry` via `onEntry`.
 *
 * - Every discrete (non-`TICK_*`) action is logged with its exact payload.
 * - `TICK_*` actions are logged only when `gamePhase` changes or a discrete
 *   state milestone occurs; steady-state ticks are suppressed.
 */
export function withStateTransitionLogging(
  reducer: (state: GameState, action: GameAction) => GameState,
  options: StateLoggerOptions
): (state: GameState, action: GameAction) => GameState {
  const { clock, onEntry, executionTimer } = options;
  let seq = 0;

  return (state: GameState, action: GameAction): GameState => {
    const next = reducer(state, action);

    const fromPhase = state.gamePhase;
    const toPhase = next.gamePhase;
    const isTick = action.type.startsWith(TICK_PREFIX);

    let shouldLog = true;
    if (isTick) {
      shouldLog = shouldLogTick(state, next);
    }

    if (shouldLog) {
      seq += 1;
      const baseEntry: StateTransitionLogEntry = {
        seq,
        timestampMs: clock(),
        action,
        fromPhase,
        toPhase,
        stateDiff: computeStateDiff(state, next),
      };
      const entry = executionTimer
        ? { ...baseEntry, executionTimeMs: executionTimer() }
        : baseEntry;
      onEntry(entry);
    }

    return next;
  };
}

/** Pure timestamp formatter (UTC clock math — no `Date`). */
function formatTimestampFromEpochMs(timestampMs: number): string {
  const totalSeconds = Math.floor(timestampMs / 1000);
  const secondsOfDay = ((totalSeconds % 86400) + 86400) % 86400;
  const pad = (n: number): string => String(n).padStart(2, '0');
  const h = Math.floor(secondsOfDay / 3600);
  const m = Math.floor((secondsOfDay % 3600) / 60);
  const s = secondsOfDay % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export interface FormatDiagnosticBundleParams {
  entries: readonly StateTransitionLogEntry[];
  errors: readonly { timestampMs: number; message: string; type: string }[];
  initialSnapshot: unknown;
  currentState: unknown;
  appVersion: string;
  userAgent: string;
  isStandalone: boolean;
  mode: 'logs' | 'error';
}

/**
 * Pure Replay-First diagnostic bundle formatter.
 *
 * Returns a Markdown string with environment metadata, a human-readable
 * transition timeline, and a ready-to-paste Vitest reproduction skeleton.
 */
export function formatDiagnosticBundle(params: FormatDiagnosticBundleParams): string {
  const {
    entries,
    errors,
    initialSnapshot,
    currentState,
    appVersion,
    userAgent,
    isStandalone,
    mode,
  } = params;
  const current = currentState as { gamePhase?: string; currentLocationId?: string } | undefined;
  const timeline = mode === 'error' ? entries.slice(-25) : entries;

  const lines: string[] = [];
  lines.push(`# Space Exploration — Diagnostic Bundle (${mode})`);
  lines.push('');
  lines.push('## Environment & Seed Metadata');
  lines.push(`- App version: ${appVersion}`);
  lines.push(`- Active game phase: ${current?.gamePhase ?? '—'}`);
  lines.push(`- Current location: ${current?.currentLocationId ?? '—'}`);
  lines.push(`- Standalone PWA: ${isStandalone}`);
  lines.push(`- User agent: ${userAgent}`);
  lines.push(`- Captured errors: ${errors.length}`);
  lines.push('');
  lines.push('## Transition Timeline');
  lines.push('');
  if (timeline.length === 0) {
    lines.push('*No transitions captured.*');
  } else {
    for (const entry of timeline) {
      const time = formatTimestampFromEpochMs(entry.timestampMs);
      const diffKeys = Object.keys(entry.stateDiff).join(', ') || '—';
      lines.push(
        `[${time}] ${entry.fromPhase} -> ${entry.toPhase} | ${entry.action.type} | ${diffKeys}`
      );
    }
  }
  if (mode === 'error' && errors.length > 0) {
    lines.push('');
    lines.push('## Last Captured Error');
    const last = errors[errors.length - 1];
    lines.push(`- [${formatTimestampFromEpochMs(last.timestampMs)}] ${last.type}: ${last.message}`);
  }
  lines.push('');
  lines.push('## Vitest Reproduction Skeleton');
  lines.push('');
  lines.push('```ts');
  lines.push(`import { gameReducer } from '@/engine/gameStateMachine';`);
  lines.push(`import type { GameState, GameAction } from '@/engine/gameStateMachine.types';`);
  lines.push('');
  lines.push(`it('reproduces reported state bug', () => {`);
  lines.push(`  const initialSnapshot: GameState = ${JSON.stringify(initialSnapshot)};`);
  lines.push(`  const actions: GameAction[] = ${JSON.stringify(entries.map((e) => e.action))};`);
  lines.push(`  const finalState = actions.reduce(gameReducer, initialSnapshot);`);
  lines.push(
    `  expect(finalState.gamePhase).toBe(${JSON.stringify(current?.gamePhase ?? 'observed')});`
  );
  lines.push(`});`);
  lines.push('```');
  lines.push('');

  return lines.join('\n');
}

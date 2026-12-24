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
import type { HackBotFaultSummary, HackBotRecord } from './hackBot.types';
import type { MinigameKind } from './minigames/minigame.types';
import { normalizeLog } from './minigames/replay';

const AUTOPYLOT_ACTION_TYPES: ReadonlySet<GameAction['type']> = new Set([
  'PYBOT_ACTIVATE',
  'PYBOT_PAUSE',
  'PYBOT_RESUME',
  'PYBOT_DEACTIVATE',
  'PYBOT_RESET_MEMORY',
  'PYBOT_PATCH_MEMORY',
  'PYBOT_STEP',
]);

/**
 * Where the ship is once the action has been applied. Lets the Log name the system,
 * body, element or lane an entry is about without replaying the run.
 */
export interface LogContext {
  readonly locationId: string;
  readonly selectedBodyId: string | null;
  /** Origin and target of the hop under way, when there is one. */
  readonly hopFromId: string | null;
  readonly hopToId: string | null;
  /** The ship's energy and credits; kept only on AutoPylot entries, which report them as telemetry. */
  readonly energy?: number;
  readonly credits?: number;
}

/** A submitted minigame log is logged as counts, so the 1000-entry ring stays small. */
export interface MinigameSubmitSummary {
  readonly type: 'MINIGAME_SUBMIT';
  readonly payload: {
    readonly kind: MinigameKind | null;
    readonly events: number;
    readonly steps: number;
  };
}

export type LoggedAction = GameAction | MinigameSubmitSummary;

export interface StateTransitionLogEntry {
  seq: number;
  timestampMs: number;
  action: LoggedAction;
  fromPhase: GamePhase;
  toPhase: GamePhase;
  stateDiff: Partial<Record<string, { prev: unknown; next: unknown }>>;
  /** Absent on entries logged before the Log learned to name places. */
  context?: LogContext;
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
const MILESTONE_KEYS: readonly (keyof GameState)[] = [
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

/** The hacked freighters that are stopped on a fault, in fleet order. */
function faultedHackBots(value: unknown): readonly HackBotFaultSummary[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((bot: Partial<HackBotRecord> | null) =>
    bot?.hijacked === true && bot.status === 'FAULT' && bot.lastFaultDump !== undefined
      ? [
          {
            id: bot.id ?? '',
            name: bot.name ?? 'Freighter',
            line: bot.lastFaultDump.line,
            trace: bot.lastFaultDump.trace,
          },
        ]
      : []
  );
}

function hasNewHackBotFault(prev: GameState, next: GameState): boolean {
  if (prev.hackBots === next.hackBots) return false;
  const before = new Set(faultedHackBots(prev.hackBots).map((fault) => fault.id));
  return faultedHackBots(next.hackBots).some((fault) => !before.has(fault.id));
}

function summarizeValue(key: string, value: unknown): unknown {
  if (key === 'hackBots') return { faults: faultedHackBots(value) };
  if (key === 'cargo' || key === 'routeSlots') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    const units = keys.reduce((sum, k) => sum + (Number(record[k]) || 0), 0);
    // `items` keeps the per-element counts so the Log can say what changed hands.
    return { units, keys, items: record };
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
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  return Object.fromEntries(
    [...keys]
      .map((key) => {
        const p = (prev as unknown as Record<string, unknown>)[key];
        const n = (next as unknown as Record<string, unknown>)[key];
        if (isEqual(p, n)) return null;
        const summary = { prev: summarizeValue(key, p), next: summarizeValue(key, n) };
        return key === 'hackBots' && isEqual(summary.prev, summary.next) ? null : [key, summary];
      })
      .filter((entry): entry is [string, { prev: unknown; next: unknown }] => entry !== null)
  );
}

function summarizeAction(state: GameState, action: GameAction): LoggedAction {
  if (action.type !== 'MINIGAME_SUBMIT') return action;
  const log = normalizeLog(action.payload.log, Number.MAX_SAFE_INTEGER);
  const kind = state.minigames.active?.kind ?? null;
  return { type: action.type, payload: { kind, events: log.events.length, steps: log.steps } };
}

function snapshotContext(state: GameState, action: GameAction): LogContext {
  const place: LogContext = {
    locationId: state.currentLocationId,
    selectedBodyId: state.selectedBodyId,
    hopFromId: state.activeHop?.fromNodeId ?? null,
    hopToId: state.activeHop?.toNodeId ?? null,
  };
  return AUTOPYLOT_ACTION_TYPES.has(action.type)
    ? { ...place, energy: state.currentEnergy, credits: state.credits }
    : place;
}

function hasMilestoneDiff(prev: GameState, next: GameState): boolean {
  return MILESTONE_KEYS.some((key) => !isEqual(prev[key], next[key]));
}

function shouldLogTick(prev: GameState, next: GameState): boolean {
  if (prev.gamePhase !== next.gamePhase) return true;
  return hasMilestoneDiff(prev, next) || hasNewHackBotFault(prev, next);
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
  // seq is a sequence counter in the logger closure; it must advance on every logged entry.
  // eslint-disable-next-line functional/no-let
  let seq = 0;

  return (state: GameState, action: GameAction): GameState => {
    const next = reducer(state, action);

    const fromPhase = state.gamePhase;
    const toPhase = next.gamePhase;
    const isTick = action.type.startsWith(TICK_PREFIX);

    const shouldLog = !isTick || shouldLogTick(state, next);

    if (shouldLog) {
      seq += 1;
      const baseEntry: StateTransitionLogEntry = {
        seq,
        timestampMs: clock(),
        action: summarizeAction(state, action),
        fromPhase,
        toPhase,
        stateDiff: computeStateDiff(state, next),
        context: snapshotContext(next, action),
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

  const headerLines = [
    `# Space Exploration — Diagnostic Bundle (${mode})`,
    '',
    '## Environment & Seed Metadata',
    `- App version: ${appVersion}`,
    `- Active game phase: ${current?.gamePhase ?? '—'}`,
    `- Current location: ${current?.currentLocationId ?? '—'}`,
    `- Standalone PWA: ${isStandalone}`,
    `- User agent: ${userAgent}`,
    `- Captured errors: ${errors.length}`,
    '',
    '## Transition Timeline',
    '',
  ];

  const timelineLines =
    timeline.length === 0
      ? ['*No transitions captured.*']
      : timeline.map((entry) => {
          const time = formatTimestampFromEpochMs(entry.timestampMs);
          const diffKeys = Object.keys(entry.stateDiff).join(', ') || '—';
          return `[${time}] ${entry.fromPhase} -> ${entry.toPhase} | ${entry.action.type} | ${diffKeys}`;
        });

  const errorLines =
    mode === 'error' && errors.length > 0
      ? [
          '',
          '## Last Captured Error',
          `- [${formatTimestampFromEpochMs(errors[errors.length - 1].timestampMs)}] ${errors[errors.length - 1].type}: ${errors[errors.length - 1].message}`,
        ]
      : [];

  const skeletonLines = [
    '',
    '## Vitest Reproduction Skeleton',
    '',
    '```ts',
    `import { gameReducer } from '@/game/gameReducer';`,
    `import type { GameState, GameAction } from '@/engine/gameStateMachine.types';`,
    '',
    `it('reproduces reported state bug', () => {`,
    `  const initialSnapshot: GameState = ${JSON.stringify(initialSnapshot)};`,
    `  const actions: GameAction[] = ${JSON.stringify(entries.map((e) => e.action))};`,
    `  const finalState = actions.reduce(gameReducer, initialSnapshot);`,
    `  expect(finalState.gamePhase).toBe(${JSON.stringify(current?.gamePhase ?? 'observed')});`,
    `});`,
    '```',
    '',
  ];

  return [...headerLines, ...timelineLines, ...errorLines, ...skeletonLines].join('\n');
}

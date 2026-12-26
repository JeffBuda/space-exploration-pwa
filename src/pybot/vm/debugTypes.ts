import { DEFAULT_VM_LIMITS, type VmRunLimits } from '../limits';

/** In-game runs execute pybot.v1.debug hooks as safe no-ops; PyBotIDE runs pause at breakpoints and steps. */
export type DebugMode = 'noop' | 'ide';

export type StepMode = 'run' | 'step_into' | 'step_over';

export type ProbeLogLevel = 'info' | 'warn' | 'error' | 'debug';

/** One log entry emitted by `pybot.v1.probe.log` (`info`, `warn`, `error`). */
export interface ProbeLogLine {
  readonly message: string;
  readonly level: ProbeLogLevel;
  readonly line: number;
}

/** Structured trace entry recorded by `pybot.v1.debug.{breakpoint,watch,dump_memory}` in both modes. */
export interface DebugEvent {
  readonly kind: 'breakpoint' | 'watch' | 'dump_memory';
  readonly line: number;
  readonly col: number;
  readonly valueRepr?: string;
  readonly memoryBytes?: number;
}

/** One local variable captured for the PyBotIDE debugger's Locals pane. */
export interface DebugLocal {
  readonly name: string;
  readonly typeName: string;
  readonly repr: string;
}

/** One active frame captured for the PyBotIDE debugger's Call Stack pane. */
export interface DebugFrame {
  readonly name: string;
  readonly line: number;
  readonly col: number;
  readonly locals: readonly DebugLocal[];
}

/** Snapshot returned when a run pauses at `breakpoint()` or a debugger step in `'ide'` mode. */
export interface DebugPause {
  readonly reason: 'breakpoint' | 'line' | 'step';
  readonly line: number;
  readonly col: number;
  readonly stepCount: number;
  /** Breakpoint hits so far, this one included. Resuming with `skipBreakpoints` set to it passes this stop. */
  readonly breakpointsHit: number;
  readonly frames: readonly DebugFrame[];
  /** The script's module-level data names, sorted; defs, builtins and imported modules are left out. */
  readonly globals: readonly DebugLocal[];
}

/** Normalised debugger stepping configuration carried inside VmState. */
export interface DebugConfig {
  readonly stepMode: StepMode;
  readonly stopAfterSteps?: number;
  readonly stepOverDepth?: number;
  readonly skipBreakpoints: number;
  /** 1-based source lines that pause the run in `'ide'` mode, inside def bodies only. */
  readonly breakLines: readonly number[];
}

/** Optional runtime configuration passed to `runProgram` / `runWithConsole`. */
export interface VmOptions {
  readonly debugMode?: DebugMode;
  readonly limits?: Partial<VmRunLimits>;
  readonly stepMode?: StepMode;
  readonly stopAfterSteps?: number;
  readonly stepOverDepth?: number;
  readonly skipBreakpoints?: number;
  readonly breakLines?: readonly number[];
  /** Records every metered charge of the run into `RunReport.trace`. Off by default; it never changes the outcome. */
  readonly trace?: boolean;
}

export const DEFAULT_DEBUG_CONFIG: DebugConfig = Object.freeze({
  stepMode: 'run',
  skipBreakpoints: 0,
  breakLines: Object.freeze([]),
});

export function resolveLimits(override?: Partial<VmRunLimits>): VmRunLimits {
  if (override === undefined) {
    return DEFAULT_VM_LIMITS;
  }
  return {
    instructions: override.instructions ?? DEFAULT_VM_LIMITS.instructions,
    callDepth: override.callDepth ?? DEFAULT_VM_LIMITS.callDepth,
    allocations: override.allocations ?? DEFAULT_VM_LIMITS.allocations,
    copiedElements: override.copiedElements ?? DEFAULT_VM_LIMITS.copiedElements,
    memoryBytes: override.memoryBytes ?? DEFAULT_VM_LIMITS.memoryBytes,
    logLines: override.logLines ?? DEFAULT_VM_LIMITS.logLines,
  };
}

export function resolveDebugConfig(options?: VmOptions): DebugConfig {
  if (options === undefined) {
    return DEFAULT_DEBUG_CONFIG;
  }
  return {
    stepMode: options.stepMode ?? 'run',
    stopAfterSteps: options.stopAfterSteps,
    stepOverDepth: options.stepOverDepth,
    skipBreakpoints: options.skipBreakpoints ?? 0,
    breakLines: options.breakLines ?? [],
  };
}

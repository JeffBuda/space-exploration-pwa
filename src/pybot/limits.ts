/** Every limit PyBot enforces, in one place so a later tier can change them (PB-007, PB-053, PB-142). */
export const PYBOT_LIMITS = Object.freeze({
  /** Characters of source (PB-142: 32 KB). Code is ASCII outside strings and comments, so this is also bytes. */
  maxSourceChars: 32 * 1024,
  maxLines: 2_000,
  maxLineChars: 200,
  /** Depth of nested (, [ and {. The parser recurses once per level, so this bounds its stack. */
  maxBracketDepth: 32,
  /** Depth of indented blocks (LANGUAGE.md section 1). */
  maxBlockDepth: 16,
  /** lambda, yield, else and ** on one logical line. Each one can nest the parser once more. */
  maxRightNestedTokens: 32,
  /** Longest left-nested chain of one operator, call or subscript, so the AST depth stays bounded. */
  maxChain: 64,
  /** VM instructions per run: one per evaluated expression or statement, plus call and loop costs (PB-053). */
  instructions: 10_000,
  /** Nested Python calls per run; the 65th raises RecursionError (LANGUAGE.md section 4). */
  callDepth: 64,
  /** Lists, tuples and dicts created per run (PB-053). */
  allocations: 10_000,
  /** Elements copied by collection updates per run (PB-127). */
  copiedElements: 200_000,
  /** Serialised size of all of memory, and of any one value stored in it, in bytes (LANGUAGE.md section 7, PB-142). */
  memoryBytes: 64 * 1024,
  /** Characters in one string (LANGUAGE.md section 3). */
  maxStringChars: 64 * 1024,
  /** Items in one list, tuple or dict (LANGUAGE.md section 3). */
  maxItems: 10_000,
  /** Lines `print` keeps per run; later lines are dropped (LANGUAGE.md section 5, PB-142). */
  printLines: 20,
  /** Characters kept of each printed line; the rest of the line is dropped. */
  printLineChars: 200,
  /** Collections inside collections that comparing, ordering, sorting and printing will follow; deeper nests fault, so no device's stack decides a result. */
  maxNesting: 64,
});

/** Per-run VM caps that can be overridden per entity (ship AutoPylot vs Recon Probe). */
export interface VmRunLimits {
  readonly instructions: number;
  readonly callDepth: number;
  readonly allocations: number;
  readonly copiedElements: number;
  readonly memoryBytes: number;
  readonly logLines: number;
}

/** Default VM limits for ship scripts (AutoPylot). */
export const DEFAULT_VM_LIMITS: VmRunLimits = Object.freeze({
  instructions: PYBOT_LIMITS.instructions,
  callDepth: PYBOT_LIMITS.callDepth,
  allocations: PYBOT_LIMITS.allocations,
  copiedElements: PYBOT_LIMITS.copiedElements,
  memoryBytes: PYBOT_LIMITS.memoryBytes,
  logLines: 50,
});

/** Per-entity VM limits for Phase 1 Recon Probes (PLAN.md §2). */
export const PROBE_VM_LIMITS: VmRunLimits = Object.freeze({
  instructions: 2_000,
  callDepth: 64,
  allocations: 10_000,
  copiedElements: PYBOT_LIMITS.copiedElements,
  memoryBytes: 64 * 1024,
  logLines: 50,
});

/** Freighter Bot scripts run under the same caps as Recon Probes: one small turn each time the freighter is idle. */
export const FREIGHTER_VM_LIMITS: VmRunLimits = Object.freeze({ ...PROBE_VM_LIMITS });

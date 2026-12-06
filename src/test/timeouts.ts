/**
 * Per-test timeout for CPU-bound sweeps (e.g. generating dozens of universes).
 * They take ~1-2s alone but blow past Vitest's 5s default when coverage or
 * other workers saturate the machine, so a slow runner must not flake them.
 */
export const HEAVY_SWEEP_TIMEOUT_MS = 30_000;

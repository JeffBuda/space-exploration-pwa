/**
 * Game constants, types, and utilities for the Space Exploration PWA.
 * Strictly models the finalized game specification.
 */
import { ELEMENTS, type PeriodicElement, type ElementRarity } from './elements';

export type { ElementRarity, PeriodicElement };

// ── Rarity visual helpers ────────────────────────────────────────────────
export const RARITY_COLORS: Record<ElementRarity, string> = {
  common: 'text-rarity-common',
  uncommon: 'text-secondary-foreground',
  rare: 'text-warning',
  epic: 'text-rarity-epic',
  legendary: 'text-rarity-legendary',
};

export const RARITY_BG: Record<ElementRarity, string> = {
  common: 'bg-background/30 border-border/50',
  uncommon: 'bg-secondary/30 border-secondary/50',
  rare: 'bg-warning-bg/30 border-warning/50',
  epic: 'bg-rarity-epic/30 border-rarity-epic/50',
  legendary: 'bg-rarity-legendary/30 border-rarity-legendary/50',
};

export function formatCredits(credits: number): string {
  return Math.floor(credits).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return s > 0 ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return mm > 0 ? `${h}h ${mm}m` : `${h}h`;
}
/** Countdown clock: `m:ss`, or `h:mm:ss` from one hour. Rounds up so it only reads 0:00 at the end. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds - 1e-9));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const ss = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const REMAINING_TIME_UNITS = [
  { label: 'day', seconds: 86_400 },
  { label: 'hour', seconds: 3_600 },
  { label: 'minute', seconds: 60 },
  { label: 'second', seconds: 1 },
] as const;

/**
 * Formats a remaining time span as "X days, Y hours, Z minutes, Q seconds".
 * Whole units only (fractions are floored); zero-valued units are omitted.
 * Negative or zero input renders as "0 seconds".
 */
export function formatRemainingTime(totalSeconds: number): string {
  let remaining = Math.max(0, Math.floor(totalSeconds));
  const parts: string[] = [];
  for (const unit of REMAINING_TIME_UNITS) {
    const count = Math.floor(remaining / unit.seconds);
    remaining -= count * unit.seconds;
    if (count > 0) parts.push(`${count} ${unit.label}${count === 1 ? '' : 's'}`);
  }
  return parts.length > 0 ? parts.join(', ') : '0 seconds';
}

// ── Slice 3: Design Bible §8 — rarity tiers & mining cycle durations ────
// The 118-element Periodic Table (src/lib/elements.ts) uses the code-tier
// names common/uncommon/rare/epic/legendary; the Bible's COMMON/UNCOMMON/
// RARE/EXOTIC/SUPERHEAVY tiers map 1:1 in order. Cycle duration is derived
// from rarity tier, not the per-element extractionDuration field, so every
// tier mines at its canonical duration (§8).
export const CYCLE_DURATION_SECONDS_BY_RARITY: Record<ElementRarity, number> = {
  common: 30, // Tier 1 COMMON (24 elements) — 30s cycle, 5–15 CR base
  uncommon: 90, // Tier 2 UNCOMMON (30 elements) — 90s cycle, 20–50 CR base
  rare: 300, // Tier 3 RARE (30 elements) — 300s (5m) cycle, 75–180 CR base
  epic: 900, // Tier 4 EXOTIC (20 elements) — 900s (15m) cycle, 250–600 CR base
  legendary: 2700, // Tier 5 SUPERHEAVY (14 elements) — 2700s (45m) cycle, 1,000–2,500 CR base
};

export function cycleDurationForRarity(rarity: ElementRarity): number {
  return CYCLE_DURATION_SECONDS_BY_RARITY[rarity];
}

// ── Sol celestial bodies (canonical starter system) ─────────────────────
// Shared by the Star System Hub screen and the App shell wiring. Minable
// elements are revealed post-scan; cycle durations follow §8 tier durations.
function solMinable(...symbols: string[]): CelestialBody['minableElements'] {
  return symbols.map((symbol) => {
    const element = getElementBySymbol(symbol);
    return {
      symbol,
      extractionDuration: element ? cycleDurationForRarity(element.rarity) : 30,
    };
  });
}

export const SOL_BODIES: CelestialBody[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    type: 'planet',
    safety: 'unsafe',
    preScanHints: ['Fe', 'Si', 'Mg'],
    scanned: false,
    minableElements: solMinable('Fe', 'Si', 'Mg'),
    landingDuration: 30,
  },
  {
    id: 'venus',
    name: 'Venus',
    type: 'planet',
    safety: 'unsafe',
    preScanHints: ['C', 'S', 'Fe'],
    scanned: false,
    minableElements: solMinable('C', 'S', 'Fe'),
    landingDuration: 45,
  },
  {
    id: 'earth',
    name: 'Earth',
    type: 'planet',
    safety: 'safe',
    preScanHints: ['H', 'O', 'Fe', 'Si', 'Al'],
    scanned: false,
    minableElements: solMinable('H', 'O', 'Fe', 'Si', 'Al'),
    landingDuration: 20,
  },
  {
    id: 'moon',
    name: 'Moon',
    type: 'moon',
    parentBodyId: 'earth',
    safety: 'safe',
    preScanHints: ['Si', 'Fe', 'Al', 'Ca', 'Ti'],
    scanned: false,
    minableElements: solMinable('Si', 'Fe', 'Al', 'Ca', 'Ti'),
    landingDuration: 10,
  },
  {
    id: 'mars',
    name: 'Mars',
    type: 'planet',
    safety: 'safe',
    preScanHints: ['Fe', 'Si', 'Mg', 'Al', 'Ca'],
    scanned: false,
    minableElements: solMinable('Fe', 'Si', 'Mg', 'Al', 'Ca'),
    landingDuration: 20,
  },
];

// ── Element helpers ──────────────────────────────────────────────────────
export function getElementBySymbol(symbol: string): PeriodicElement | undefined {
  return ELEMENTS.find((e) => e.symbol === symbol);
}

// ── Celestial bodies ──────────────────────────────────────────────────────
export interface CelestialBody {
  id: string;
  name: string;
  type: 'star' | 'planet' | 'moon';
  /** Parent planet id for moons; null/undefined for planets. */
  parentBodyId?: string | null;
  safety: 'safe' | 'unsafe';
  preScanHints: string[]; // element symbols likely minable here
  scanned: boolean;
  minableElements: { symbol: string; extractionDuration: number }[];
  landingDuration: number; // seconds
}

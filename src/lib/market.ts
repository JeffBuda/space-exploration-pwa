/**
 * Deterministic port market pricing.
 *
 * Every spaceport publishes static bid/ask quotes per element, seeded
 * deterministically from the system id so the same port always shows the same
 * prices. Engine-free: no React, DOM, or engine imports.
 *
 * Pricing rules (per the spec):
 *  - Bid within [0.70x, 1.40x] of base value, whole-integer CR.
 *  - Ask within [1.10x, 1.80x] of base value, whole-integer CR.
 *  - Ask strictly greater than bid at every port.
 */

import { ELEMENTS, type PeriodicElement } from './elements';

export interface PortPrice extends PeriodicElement {
  /** Port bid price (what the port pays to buy the element from the ship). */
  bid: number;
  /** Port ask price (what the port charges to sell the element to the ship). */
  ask: number;
}

export interface PortMarket {
  systemId: string;
  prices: Readonly<Record<string, PortPrice>>;
}

/** Simple LCG seeded deterministically from a string. */
function createSeededRng(seedStr: string, extraSeed = 7): () => number {
  let state = 0;
  for (let i = 0; i < seedStr.length; i++) {
    state = (state * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  state = (state + extraSeed) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Generate the bid/ask market for a spaceport system, deterministic from systemId. */
export function getPortMarket(systemId: string): PortMarket {
  const rng = createSeededRng(`market-${systemId}`, 7);
  const prices: Record<string, PortPrice> = {};

  for (const el of ELEMENTS) {
    const base = el.baselineValue;
    const bid = Math.floor(base * (0.70 + rng() * 0.70)); // [0.70x, 1.40x) base
    let ask = Math.floor(base * (1.10 + rng() * 0.70)); // [1.10x, 1.80x) base

    // Clamp ask into range and guarantee ask > bid with whole-integer CR.
    const maxAsk = Math.floor(base * 1.8);
    ask = Math.min(Math.max(ask, bid + 1), maxAsk);

    prices[el.symbol] = { ...el, bid, ask };
  }

  return { systemId, prices };
}

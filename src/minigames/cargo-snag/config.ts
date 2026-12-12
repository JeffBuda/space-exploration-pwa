/** Cargo Snag's seeded layout: which elements the bays hide, and where the Scanner Surge sits. */
import { createScopedRng, randomIntInclusive, type SeededRng } from '@/engine/codexNaming';
import { MINIGAME } from '@/engine/constants';
import type { Params } from '@/engine/minigames/minigame.types';
import { resolveParams } from '@/engine/minigames/params';
import { CARGO_SNAG, CARGO_SNAG_ELEMENTS } from './constants';
import { CARGO_SNAG_PARAMS } from './params';
import type { CargoSnagConfig, CargoSnagTile } from './types';

const LAYOUT_SALT = 409;
const DEFAULT_PARAMS = resolveParams(CARGO_SNAG_PARAMS);

function shuffled<T>(rng: SeededRng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomIntInclusive(rng, 0, i);
    const held = out[i];
    out[i] = out[j];
    out[j] = held;
  }
  return out;
}

function tilesFor(elementCount: number): CargoSnagTile[] {
  const triplets = Array.from({ length: elementCount }, (_, elementIndex) =>
    Array.from({ length: CARGO_SNAG.MATCH_REQUIRED }, (): CargoSnagTile => ({
      kind: 'ELEMENT',
      elementIndex,
    }))
  ).flat();
  return [...triplets, { kind: 'SURGE' }];
}

/** The config of the attempt identified by `key`, under `params` (the defaults when absent). */
export function cargoSnagConfigFor(key: string, params: Params = DEFAULT_PARAMS): CargoSnagConfig {
  const resolved = resolveParams(CARGO_SNAG_PARAMS, params);
  const rng = createScopedRng(key, LAYOUT_SALT);
  const elements = shuffled(rng, CARGO_SNAG_ELEMENTS).slice(0, CARGO_SNAG.ELEMENT_COUNT);
  return {
    windowSteps: resolved.timeLimitSeconds * MINIGAME.STEPS_PER_SECOND,
    targetTriplets: resolved.targetTriplets,
    elements,
    tiles: shuffled(rng, tilesFor(elements.length)),
  };
}

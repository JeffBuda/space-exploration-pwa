/** Cargo Snag's seeded layout: which elements the bays hide, and where the Scanner Surge sits. */
import { createScopedRng, randomIntInclusive, type SeededRng } from '@/engine/codexNaming';
import { MINIGAME } from '@/engine/constants';
import type { Course, Params } from '@/engine/minigames/minigame.types';
import { resolveParams } from '@/engine/minigames/params';
import { CARGO_SNAG, CARGO_SNAG_ELEMENTS } from './constants';
import { CARGO_SNAG_PARAMS } from './params';
import type { CargoSnagConfig, CargoSnagElement, CargoSnagTile } from './types';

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

/**
 * The elements a run may hide: this game's pool intersected with the elements its port listed
 * when the run started. A pool too small to fill the bays falls back to the full pool, so the
 * market can never break the layout. A course without a listing (practice, a save from before
 * port listings) keeps the full pool.
 */
function marketPool(course: Course | undefined): readonly CargoSnagElement[] {
  const listed = course?.listedSymbols;
  if (listed === undefined) return CARGO_SNAG_ELEMENTS;
  const symbols = new Set(listed.split(','));
  const pool = CARGO_SNAG_ELEMENTS.filter((element) => symbols.has(element.symbol));
  return pool.length >= CARGO_SNAG.ELEMENT_COUNT ? pool : CARGO_SNAG_ELEMENTS;
}

/** The config of the attempt identified by `key`, under `params` (the defaults when absent) and its `course`. */
export function cargoSnagConfigFor(
  key: string,
  params: Params = DEFAULT_PARAMS,
  course?: Course
): CargoSnagConfig {
  const resolved = resolveParams(CARGO_SNAG_PARAMS, params);
  const rng = createScopedRng(key, LAYOUT_SALT);
  const elements = shuffled(rng, marketPool(course)).slice(0, resolved.elementCount);
  const stepsPerTenth = MINIGAME.STEPS_PER_SECOND / 10;
  return {
    windowSteps: resolved.timeLimitSeconds * MINIGAME.STEPS_PER_SECOND,
    surgeBonusSteps: resolved.surgeBonusTenths * stepsPerTenth,
    mismatchHighlightSteps: resolved.mismatchHighlightTenths * stepsPerTenth,
    targetTriplets: resolved.targetTriplets,
    elements,
    tiles: shuffled(rng, tilesFor(elements.length)),
  };
}

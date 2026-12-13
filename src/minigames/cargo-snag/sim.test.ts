import { describe, expect, it } from 'vitest';
import { CARGO_SNAG } from './constants';
import { cargoSnagConfigFor } from './config';
import { CARGO_SNAG_MAX_STEPS, CARGO_SNAG_SIM as sim } from './sim';
import type { CargoSnagConfig, CargoSnagInput, CargoSnagSimState, CargoSnagTile } from './types';

const element = (elementIndex: number): CargoSnagTile => ({ kind: 'ELEMENT', elementIndex });
const surge: CargoSnagTile = { kind: 'SURGE' };
const flip = (bay: number): CargoSnagInput => ({ kind: 'FLIP', bay });
const reset: CargoSnagInput = { kind: 'RESET_CHAIN' };
const idle = (steps: number): null[] => Array.from({ length: steps }, () => null);

/** Bays 0-2 hold gold, bay 3 hydrogen, bay 4 the Scanner Surge. */
const layout: CargoSnagConfig = {
  windowSteps: 100,
  surgeBonusSteps: 150,
  mismatchHighlightSteps: 18,
  targetTriplets: 1,
  elements: [
    { symbol: 'Au', name: 'Gold', rarity: 'RARE' },
    { symbol: 'H', name: 'Hydrogen', rarity: 'COMMON' },
  ],
  tiles: [element(0), element(0), element(0), element(1), surge],
};

/** Plays one input per step (null for an idle step) and returns the state after the last one. */
function playOut(
  config: CargoSnagConfig,
  inputs: readonly (CargoSnagInput | null)[]
): CargoSnagSimState {
  return inputs.reduce<CargoSnagSimState>(
    (state, input) => sim.step(config, state, input),
    sim.init(config)
  );
}

describe('Cargo Snag sim', () => {
  it('starts playing with nothing open', () => {
    expect(sim.init(layout)).toEqual({
      mode: 'PLAYING',
      step: 0,
      closesAtStep: 100,
      chain: [],
      cleared: [],
      mismatch: [],
      mismatchUntilStep: 0,
      triplets: 0,
      locked: [],
    });
  });

  it('locks a triplet and wins when it is the target', () => {
    expect(playOut(layout, [flip(0), flip(1), flip(2)])).toMatchObject({
      mode: 'WON',
      triplets: 1,
      cleared: [0, 1, 2],
      chain: [],
      locked: [0],
    });
  });

  it('records only locked triplets, in lock order, never a surge or a wrong pick', () => {
    const twoTargets: CargoSnagConfig = { ...layout, targetTriplets: 2 };
    expect(playOut(twoTargets, [flip(4), flip(0), flip(3)])).toMatchObject({ locked: [] });
    const state = playOut(layout, [flip(0), flip(1), flip(2)]);
    expect(state.locked).toEqual([0]);
  });

  it('re-hides a wrong pick and flashes it', () => {
    expect(playOut(layout, [flip(0), flip(3)])).toMatchObject({
      mode: 'PLAYING',
      chain: [],
      mismatch: [0, 3],
      mismatchUntilStep: 1 + layout.mismatchHighlightSteps,
    });
  });

  it('clears the flash once its highlight has run', () => {
    const inputs = [flip(0), flip(3), ...idle(layout.mismatchHighlightSteps + 2)];
    expect(playOut(layout, inputs).mismatch).toEqual([]);
  });

  it('clears the flash at once on the next tap, which opens a new chain', () => {
    expect(playOut(layout, [flip(0), flip(3), flip(1)])).toMatchObject({
      mismatch: [],
      chain: [1],
    });
  });

  it('ignores a tap on a bay that is already open', () => {
    expect(playOut(layout, [flip(0), flip(0)]).chain).toEqual([0]);
  });

  it('empties the chain on a reset', () => {
    expect(playOut(layout, [flip(0), flip(1), reset]).chain).toEqual([]);
  });

  it('a Scanner Surge clears its bay and pushes the window out', () => {
    expect(playOut(layout, [flip(4)])).toMatchObject({
      cleared: [4],
      closesAtStep: 100 + layout.surgeBonusSteps,
    });
  });

  it('times out when the window closes with no triplet', () => {
    expect(playOut(layout, idle(100))).toMatchObject({ mode: 'TIMED_OUT', step: 100 });
  });

  it('stays put once it has ended', () => {
    const won = playOut(layout, [flip(0), flip(1), flip(2)]);
    expect(sim.step(layout, won, null)).toBe(won);
  });

  it('no run can outlast the sim maximum, even with the longest window and a surge', () => {
    const longest = cargoSnagConfigFor('longest', {
      timeLimitSeconds: CARGO_SNAG.TIME_LIMIT_SECONDS.MAX,
    });
    expect(longest.windowSteps + longest.surgeBonusSteps).toBeLessThanOrEqual(CARGO_SNAG_MAX_STEPS);
  });

  it('decodes a bay or the reset, and nothing else', () => {
    expect(sim.decodeInput([0])).toEqual(flip(0));
    expect(sim.decodeInput([24])).toEqual(flip(24));
    expect(sim.decodeInput([25])).toEqual(reset);
    expect([[26], [-1], [1.5], [], [1, 2]].map((raw) => sim.decodeInput(raw))).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it('encodes every input to the value it decodes from', () => {
    for (const input of [flip(0), flip(24), reset]) {
      expect(sim.decodeInput(sim.encodeInput(input))).toEqual(input);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { cargoSnagConfigFor } from '../config';
import { CARGO_SNAG_SIM } from '../sim';
import type { CargoSnagConfig, CargoSnagSimState } from '../types';
import {
  bayView,
  cargoSnagSummaryLines,
  chainSummary,
  lockedElementNames,
  secondsLeft,
} from './cargoSnagView';

const config: CargoSnagConfig = cargoSnagConfigFor('view-check');
const bayOf = (kind: 'ELEMENT' | 'SURGE'): number =>
  config.tiles.findIndex((tile) => tile.kind === kind);
const start: CargoSnagSimState = CARGO_SNAG_SIM.init(config);

const elementBay = bayOf('ELEMENT');
const elementTile = config.tiles[elementBay];
const element = config.elements[elementTile.kind === 'ELEMENT' ? elementTile.elementIndex : 0];
const rarityWord = `${element.rarity.charAt(0)}${element.rarity.slice(1).toLowerCase()}`;

describe('Cargo Snag bay view', () => {
  it('shows a hidden bay by its number, without its element', () => {
    expect(bayView(config, start, 0)).toMatchObject({
      tone: 'HIDDEN',
      face: '01',
      ariaLabel: 'Hidden bay 01',
      disabled: false,
    });
  });

  it('shows an open element by its symbol, and an open bay cannot be tapped again', () => {
    const state: CargoSnagSimState = { ...start, chain: [elementBay] };
    expect(bayView(config, state, elementBay)).toMatchObject({
      tone: 'CHAIN',
      face: element.symbol,
      disabled: true,
    });
  });

  it('names a cleared element by its name and rarity', () => {
    const state: CargoSnagSimState = { ...start, cleared: [elementBay] };
    expect(bayView(config, state, elementBay).ariaLabel).toBe(`${element.name}, ${rarityWord}`);
  });

  it('keeps a wrong pick tappable while it flashes', () => {
    const state: CargoSnagSimState = { ...start, mismatch: [elementBay] };
    expect(bayView(config, state, elementBay)).toMatchObject({
      tone: 'MISMATCH',
      disabled: false,
    });
  });

  it('names the Scanner Surge by its seconds once it is cleared', () => {
    const surge = bayOf('SURGE');
    expect(bayView(config, { ...start, cleared: [surge] }, surge)).toMatchObject({
      tone: 'CLEARED',
      face: '+2.5s',
      disabled: true,
    });
  });

  it('disables every bay once the run has ended', () => {
    const ended: CargoSnagSimState = { ...start, mode: 'TIMED_OUT' };
    expect(bayView(config, ended, 0).disabled).toBe(true);
  });
});

describe('Cargo Snag status', () => {
  it('summarises the chain with its element and rarity, and nothing when empty', () => {
    expect(chainSummary(config, start)).toBeNull();
    expect(chainSummary(config, { ...start, chain: [elementBay] })?.label).toBe(
      `${element.symbol} · 1 of 3 · ${rarityWord}`
    );
  });

  it('names the locked elements of a held final state, and nothing without one', () => {
    expect(lockedElementNames({ locked: [0, 99] }, config)).toEqual([config.elements[0]?.name]);
    expect(lockedElementNames({ locked: 'x' }, config)).toBeUndefined();
    expect(lockedElementNames({ locked: [1.5] }, config)).toBeUndefined();
    expect(lockedElementNames(null, config)).toBeUndefined();
    expect(lockedElementNames({}, config)).toBeUndefined();
    expect(cargoSnagSummaryLines(undefined, config)).toEqual([]);
    expect(cargoSnagSummaryLines({ locked: [] }, config)).toEqual(['Elements locked: none.']);
  });

  it('rounds the time left up to whole seconds and never goes below zero', () => {
    expect(secondsLeft({ ...start, step: 1 })).toBe(Math.ceil((start.closesAtStep - 1) / 60));
    expect(secondsLeft({ ...start, step: start.closesAtStep + 5 })).toBe(0);
  });
});

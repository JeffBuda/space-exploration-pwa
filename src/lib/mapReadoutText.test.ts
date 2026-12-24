import { describe, expect, it } from 'vitest';
import { MAP_READOUT_MAX_ELEMENTS, type MapBodyDetail } from './mapDetail';
import { bodyReadout, portReadout } from './mapReadoutText';

const body = (extra: Partial<MapBodyDetail> = {}): MapBodyDetail => ({
  id: 'b',
  name: 'Kepler b',
  kind: 'planet',
  parentBodyId: null,
  scanned: true,
  unsafe: false,
  colony: null,
  elements: [
    { symbol: 'Fe', knowledge: 'held' },
    { symbol: 'Au', knowledge: 'discovered' },
    { symbol: 'Xe', knowledge: 'undiscovered' },
  ],
  ...extra,
});

describe('bodyReadout', () => {
  it('marks held, discovered and undiscovered elements differently', () => {
    expect(
      bodyReadout(body())
        .rows.flat()
        .map((t) => t.text)
    ).toEqual(['●Fe', '✓Au', '?Xe']);
  });

  it('warns only on scanned unsafe bodies', () => {
    expect(bodyReadout(body({ unsafe: true })).warning).toBe('⚠ Unsafe');
    expect(bodyReadout(body()).warning).toBeNull();
  });

  it('names a colony under the warning, and counts its line', () => {
    expect(bodyReadout(body()).colony).toBeNull();
    const active = bodyReadout(body({ colony: { state: 'active', pct: 3 } }));
    expect(active.colony).toBe('⚑ Colony 3%');
    const building = bodyReadout(body({ unsafe: true, colony: { state: 'building', pct: 2 } }));
    expect(building.colony).toBe('⚒ Building 2%');
    expect(building.lineCount).toBe(bodyReadout(body({ unsafe: true })).lineCount + 1);
  });

  it('caps the list and flags the ellipsis', () => {
    const many = Array.from({ length: MAP_READOUT_MAX_ELEMENTS + 3 }, (_, i) => ({
      symbol: `E${i}`,
      knowledge: 'discovered' as const,
    }));
    const block = bodyReadout(body({ elements: many }));
    expect(block.rows.flat()).toHaveLength(MAP_READOUT_MAX_ELEMENTS);
    expect(block.truncated).toBe(true);
  });

  it('counts a title, a warning and an element line as lines', () => {
    expect(bodyReadout(body({ unsafe: true })).lineCount).toBe(3);
    expect(bodyReadout(body({ elements: [] })).lineCount).toBe(1);
  });

  it('wraps tokens into rows of three on a body and two at a port', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({
      symbol: `E${i}`,
      knowledge: 'discovered' as const,
    }));
    expect(bodyReadout(body({ elements: many })).rows.map((r) => r.length)).toEqual([3, 3]);
    const stock = many.map((e) => ({ ...e, bid: 1 }));
    expect(portReadout({ elements: stock, hiddenCount: 0 }).rows.map((r) => r.length)).toEqual([
      2, 2, 2,
    ]);
  });

  it('gives a lone ellipsis its own row', () => {
    const block = portReadout({ elements: [], hiddenCount: 2 });
    expect(block.lineCount).toBe(2);
  });

  it('reserves the widest line', () => {
    expect(bodyReadout(body({ name: 'A', elements: [] })).widthChars).toBe(1);
    expect(bodyReadout(body()).widthChars).toBeGreaterThanOrEqual('Kepler b'.length);
  });
});

describe('portReadout', () => {
  it('adds the port bid to each element and flags hidden stock', () => {
    const block = portReadout({
      elements: [{ symbol: 'Fe', knowledge: 'held', bid: 12 }],
      hiddenCount: 4,
    });
    expect(block.title).toBe('PORT STOCK');
    expect(block.rows.flat().map((t) => t.text)).toEqual(['●Fe 12']);
    expect(block.truncated).toBe(true);
  });

  it('has no element line when the player knows no stock', () => {
    expect(portReadout({ elements: [], hiddenCount: 0 }).lineCount).toBe(1);
  });
});

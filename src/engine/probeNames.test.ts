import { describe, expect, it } from 'vitest';
import { EXPLORER_NAMES, probeNameFor } from './probeNames';

describe('EXPLORER_NAMES', () => {
  it('lists 100 unique single-word ASCII names in alphabetical order', () => {
    expect(EXPLORER_NAMES).toHaveLength(100);
    expect(new Set(EXPLORER_NAMES).size).toBe(100);
    expect(EXPLORER_NAMES.every((name) => /^[A-Z][A-Za-z]+$/.test(name))).toBe(true);
    expect([...EXPLORER_NAMES].sort((a, b) => a.localeCompare(b, 'en'))).toEqual(EXPLORER_NAMES);
  });
});

describe('probeNameFor', () => {
  it('names the first probe after the first explorer, round one', () => {
    expect(probeNameFor(1)).toBe('Aldrin-1');
    expect(probeNameFor(2)).toBe('Amundsen-1');
  });

  it('uses every explorer once before starting round two', () => {
    expect(probeNameFor(100)).toBe('Zheng-1');
    expect(probeNameFor(101)).toBe('Aldrin-2');
    expect(probeNameFor(102)).toBe('Amundsen-2');
    expect(probeNameFor(250)).toBe('Lovell-3');
  });

  it('never repeats a name across the first thousand launches', () => {
    const names = Array.from({ length: 1000 }, (_, i) => probeNameFor(i + 1));
    expect(new Set(names).size).toBe(1000);
  });

  it('treats a launch number below 1 as the first launch', () => {
    expect(probeNameFor(0)).toBe('Aldrin-1');
    expect(probeNameFor(-5)).toBe('Aldrin-1');
  });
});

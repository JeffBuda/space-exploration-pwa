import { describe, expect, it } from 'vitest';
import {
  displayProbeKey,
  nameMatchesKey,
  parseSpokenProbeName,
  probeNameKey,
} from './copilotProbeRef';

describe('parseSpokenProbeName', () => {
  it.each([
    ['magellan-1', 'magellan', 1],
    ['magellan 1', 'magellan', 1],
    ['magellan one', 'magellan', 1],
    ['magellan dash one', 'magellan', 1],
    ['magellan - 12', 'magellan', 12],
    ['magellan-twenty', 'magellan', 20],
    ['probe magellan-2', 'magellan', 2],
    ['magellan', 'magellan', null],
    ['probe magellan', 'magellan', null],
  ])('reads "%s"', (text, explorer, round) => {
    expect(parseSpokenProbeName(text)).toEqual({ explorer, round });
  });

  it.each(['probe 2', 'sol', 'magellan one two', 'magellan-', 'this probe', 'magellanic'])(
    'does not read "%s" as a probe name',
    (text) => {
      expect(parseSpokenProbeName(text)).toBeNull();
    }
  );
});

describe('probe name keys', () => {
  it('writes a full name as explorer-round and a bare explorer as itself', () => {
    expect(probeNameKey({ explorer: 'cook', round: 3 })).toBe('cook-3');
    expect(probeNameKey({ explorer: 'cook', round: null })).toBe('cook');
  });

  it('matches a full key to one probe and a bare key to every round of that explorer', () => {
    expect(nameMatchesKey('Cook-3', 'cook-3')).toBe(true);
    expect(nameMatchesKey('Cook-3', 'cook-1')).toBe(false);
    expect(nameMatchesKey('Cook-3', 'cook')).toBe(true);
    expect(nameMatchesKey('Cooke-3', 'cook')).toBe(false);
    expect(nameMatchesKey(undefined, 'cook')).toBe(false);
  });

  it('shows a key the way a player reads a name', () => {
    expect(displayProbeKey('cook-3')).toBe('Cook-3');
  });
});

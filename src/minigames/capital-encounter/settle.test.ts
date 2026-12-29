import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { ELEMENTS } from '@/lib/elements';
import { capitalEncounterConfigFor } from './config';
import { ENEMY_CLASSES } from './constants';
import {
  bountyOf,
  capitalEncounterLose,
  capitalEncounterWin,
  lossPercentOf,
  salvageOf,
} from './settle';

const KEY = 'settle::1';
const hold = (): GameState => ({
  ...createInitialGameState('settle-seed'),
  gamePhase: 'MINIGAME',
  credits: 100,
  cargo: { Fe: 10, Au: 4, Ag: 1 },
});
const gunship = (enemyTier = 1) => capitalEncounterConfigFor(KEY, { enemyClass: 1, enemyTier });

describe('what a wreck pays', () => {
  it('scales the bounty by class and tier', () => {
    expect(bountyOf(gunship(1))).toBe(ENEMY_CLASSES[0].bounty);
    expect(bountyOf(gunship(3))).toBe(ENEMY_CLASSES[0].bounty * 3);
  });

  it('draws 2 + tier units from the class salvage list, the same every time', () => {
    const items = salvageOf(KEY, gunship(2));
    expect(items.reduce((sum, item) => sum + item.quantity, 0)).toBe(4);
    items.forEach((item) => {
      expect(ENEMY_CLASSES[0].salvage).toContain(item.symbol);
    });
    expect(salvageOf(KEY, gunship(2))).toEqual(items);
  });

  it('only ever names real elements', () => {
    const known = new Set(ELEMENTS.map((element) => element.symbol));
    ENEMY_CLASSES.flatMap((cls) => cls.salvage).forEach((symbol) => {
      expect(known.has(symbol), symbol).toBe(true);
    });
  });
});

describe('what a loss costs', () => {
  it('takes the whole hold for a destroyed or struck ship and half for anything else', () => {
    expect(lossPercentOf('DESTROYED')).toBe(100);
    expect(lossPercentOf('STRUCK')).toBe(100);
    expect(lossPercentOf('ESCAPED')).toBe(50);
    expect(lossPercentOf('ABANDONED')).toBe(50);
    expect(lossPercentOf('POINTS_LOSS')).toBe(50);
    expect(lossPercentOf('ASSIST')).toBe(50);
    expect(lossPercentOf(undefined)).toBe(50);
  });
});

describe('the endings', () => {
  it('a win pays credits and salvage, marks the kill and goes home', () => {
    const state = hold();
    const next = capitalEncounterWin(state, { key: KEY, setup: { params: { enemyClass: 1 } } });
    expect(next.credits).toBe(state.credits + ENEMY_CLASSES[0].bounty);
    const gained = salvageOf(KEY, gunship());
    gained.forEach((item) => {
      expect(next.cargo[item.symbol]).toBeGreaterThanOrEqual(item.quantity);
    });
    expect(next.milestones.capitalShipsDestroyedCount).toBe(1);
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('a win with no recorded key only goes home', () => {
    const state = hold();
    const next = capitalEncounterWin(state, {});
    expect(next.credits).toBe(state.credits);
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('a jump takes half of every stack and a death takes all of it', () => {
    const jumped = capitalEncounterLose(hold(), { key: KEY, finalMode: 'ESCAPED' });
    expect(jumped.cargo).toEqual({ Fe: 5, Au: 2 });
    expect(jumped.gamePhase).toBe('STAR_SYSTEM_HUB');
    const dead = capitalEncounterLose(hold(), { key: KEY, finalMode: 'DESTROYED' });
    expect(dead.cargo).toEqual({});
  });
});

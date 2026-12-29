import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import { capitalEncounterConfigFor } from './config';
import { ENEMY_CLASSES, PLAYER_LEVELS } from './constants';

describe('the seeded config', () => {
  it('is the same for the same key and varies with it', () => {
    expect(capitalEncounterConfigFor('a')).toEqual(capitalEncounterConfigFor('a'));
    expect(capitalEncounterConfigFor('a').seed).not.toBe(capitalEncounterConfigFor('b').seed);
  });

  it('pins the class when a param names one', () => {
    expect(capitalEncounterConfigFor('a', { enemyClass: 4 }).classIndex).toBe(3);
  });

  it('raises the enemy with its tier', () => {
    const one = capitalEncounterConfigFor('a', { enemyClass: 1, enemyTier: 1 });
    const three = capitalEncounterConfigFor('a', { enemyClass: 1, enemyTier: 3 });
    expect(one.enemy.hull).toBe(ENEMY_CLASSES[0].loadout.hull);
    expect(three.enemy.hull).toBeGreaterThan(one.enemy.hull);
    expect(three.enemy.beamDmg).toBeGreaterThan(one.enemy.beamDmg);
    expect(three.enemy.shieldAbsorb).toBeGreaterThan(one.enemy.shieldAbsorb);
  });

  it('builds the player ship from its level params', () => {
    const top = capitalEncounterConfigFor('a', {
      playerHull: 5,
      playerBeam: 5,
      playerMissile: 5,
      playerShield: 5,
      playerPd: 5,
    });
    expect(top.player.hull).toBe(PLAYER_LEVELS.hull[4]);
    expect(top.player.beamMounts).toBe(PLAYER_LEVELS.beamMounts[4]);
    expect(top.player.launchers).toBe(PLAYER_LEVELS.launchers[4]);
    expect(top.player.shieldGens).toBe(PLAYER_LEVELS.shieldGens[4]);
    expect(top.player.pdShots).toBe(PLAYER_LEVELS.pdShots[4]);
  });

  it('applies the global percent knobs and the walk-away limit', () => {
    const base = capitalEncounterConfigFor('a', { enemyClass: 1 });
    const strong = capitalEncounterConfigFor('a', {
      enemyClass: 1,
      beamDamagePct: 200,
      ceilingMinutes: 5,
    });
    expect(strong.player.beamDmg).toBe(base.player.beamDmg * 2);
    expect(strong.ceilingSteps).toBe(5 * 60 * MINIGAME.STEPS_PER_SECOND);
  });
});

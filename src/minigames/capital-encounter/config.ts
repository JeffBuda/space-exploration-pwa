/**
 * Capital Encounter's seeded config: which enemy class, how strong each ship is, and the tuned
 * rules. The player's ship is built from the level params; when ship upgrades exist, read the
 * levels from the run's `course` here instead.
 */
import { createScopedRng, randomIntInclusive } from '@/engine/codexNaming';
import type { Params } from '@/engine/minigames/minigame.types';
import { resolveParams } from '@/engine/minigames/params';
import { MINIGAME } from '@/engine/constants';
import { ENEMY_CLASSES, PLAYER_LEVELS, TIER_STEP } from './constants';
import { CAPITAL_ENCOUNTER_PARAMS } from './params';
import type { CapitalEncounterConfig, ShipLoadout } from './types';

const CLASS_SALT = 811;
const SEED_SALT = 823;
const DEFAULT_PARAMS = resolveParams(CAPITAL_ENCOUNTER_PARAMS);

const pct = (value: number, percent: number): number => Math.floor((value * percent) / 100);

type Resolved = Readonly<Record<string, number>>;

/** The player's ship at the levels the params name. */
function playerLoadout(p: Resolved): ShipLoadout {
  const at = (table: readonly number[], level: number): number => table[level - 1];
  return {
    hull: at(PLAYER_LEVELS.hull, p.playerHull),
    beamMounts: at(PLAYER_LEVELS.beamMounts, p.playerBeam),
    beamDmg: at(PLAYER_LEVELS.beamDmg, p.playerBeam),
    launchers: at(PLAYER_LEVELS.launchers, p.playerMissile),
    missileDmg: at(PLAYER_LEVELS.missileDmg, p.playerMissile),
    ammo: at(PLAYER_LEVELS.ammo, p.playerMissile),
    cooldown: 1,
    shieldGens: at(PLAYER_LEVELS.shieldGens, p.playerShield),
    shieldAbsorb: at(PLAYER_LEVELS.shieldAbsorb, p.playerShield),
    pdShots: at(PLAYER_LEVELS.pdShots, p.playerPd),
    pdPassive: at(PLAYER_LEVELS.pdPassive, p.playerPd),
    drive: 1,
  };
}

/** An enemy class at a tier: more hull and damage, tougher shields and point defense. */
function tiered(base: ShipLoadout, tier: number): ShipLoadout {
  const steps = tier - 1;
  const dmgPct = 100 + TIER_STEP.DMG_PCT * steps;
  return {
    ...base,
    hull: pct(base.hull, 100 + TIER_STEP.HULL_PCT * steps),
    beamDmg: pct(base.beamDmg, dmgPct),
    missileDmg: pct(base.missileDmg, dmgPct),
    shieldAbsorb: base.shieldAbsorb + TIER_STEP.ABSORB * steps,
    pdPassive: base.pdPassive + TIER_STEP.PD * steps,
  };
}

/** The global knobs, applied to both ships alike. */
function tuned(ship: ShipLoadout, p: Resolved): ShipLoadout {
  return {
    ...ship,
    beamDmg: pct(ship.beamDmg, p.beamDamagePct),
    missileDmg: pct(ship.missileDmg, p.missileDamagePct),
    shieldAbsorb: pct(ship.shieldAbsorb, p.shieldAbsorbPct),
    pdPassive: pct(ship.pdPassive, p.pdPassivePct),
  };
}

const seededClass = (key: string): number =>
  randomIntInclusive(createScopedRng(key, CLASS_SALT), 0, ENEMY_CLASSES.length - 1);

/** The config of the attempt identified by `key`, under `params` (the defaults when absent). */
export function capitalEncounterConfigFor(
  key: string,
  params: Params = DEFAULT_PARAMS
): CapitalEncounterConfig {
  const p = resolveParams(CAPITAL_ENCOUNTER_PARAMS, params);
  const classIndex = p.enemyClass > 0 ? p.enemyClass - 1 : seededClass(key);
  const spec = ENEMY_CLASSES[classIndex];
  return {
    classIndex,
    tier: p.enemyTier,
    player: tuned(playerLoadout(p), p),
    enemy: tuned(tiered(spec.loadout, p.enemyTier), p),
    doctrine: spec.doctrine,
    turnCap: p.turnCap,
    ceilingSteps: p.ceilingMinutes * 60 * MINIGAME.STEPS_PER_SECOND,
    flight: p.missileFlightTurns,
    bypassPct: p.missileBypassPct,
    beamShieldPct: p.beamShieldPct,
    leakPct: p.hullLeakPct,
    subHpPct: p.subsystemHpPct,
    pdActivePct: p.pdActivePct,
    pdCost: p.pdCost,
    repairCost: p.repairCost,
    repairPct: p.repairHpPct,
    spoolCost: p.spoolCost,
    spoolTurns: p.spoolTurns,
    surrenderTurns: p.surrenderTurns,
    seed: randomIntInclusive(createScopedRng(key, SEED_SALT), 1, 2_147_483_646),
  };
}

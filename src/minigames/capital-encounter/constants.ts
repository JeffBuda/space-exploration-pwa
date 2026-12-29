/** Capital Encounter's numbers: fixed rules, the player's upgrade table and the enemy classes. */
import type { Doctrine, EnemyClass, ShipLoadout } from './types';

export const CAPITAL_ENCOUNTER = {
  /** A d100 roll at or above this wins (about 30%). */
  D100_SUCCESS_THRESHOLD: 71,
  REACTOR_EN: 10,
  /** EN one beam mount, launcher or shield generator can take in a turn. */
  EN_PER_MOUNT: 2,
  /** An enemy under this hull percent spends no EN on repairs. */
  REPAIR_MIN_HULL_PCT: 30,
  /** Shields never stop more than this percent. */
  MAX_ABSORB_PCT: 92,
  /** Steps between the oracle's orders, so an autoplay run can be watched. */
  ORACLE_SPACING_STEPS: 45,
  TURN_CAP: { MIN: 6, MAX: 20, DEFAULT: 12 },
  CEILING_MINUTES: { MIN: 4, MAX: 10, DEFAULT: 10 },
} as const;

/** System numbers, in the order of `ShipState.sys`. */
export const SYSTEM = { SHIELDS: 0, BEAM: 1, MISSILES: 2, DRIVE: 3 } as const;
export const SYSTEM_NAMES: readonly string[] = ['Shields', 'Beam', 'Missiles', 'Drive'];
/** The bit a system holds in a per-turn change mask. */
export const SYSTEM_BITS: readonly number[] = [1, 2, 4, 8];
/** The target number that aims at the hull itself. */
export const HULL_TARGET = 4;
export const TELL = { NONE: 0, BEAM: 1, MISSILE: 2, SHIELD: 3 } as const;

/** Steps one tier or level adds to an enemy's numbers, in percent or points. */
export const TIER_STEP = { HULL_PCT: 10, DMG_PCT: 8, ABSORB: 3, PD: 4 } as const;
export const LEVEL_MAX = 5;

/** The player's ship by upgrade level: index 0 is level 1. */
export const PLAYER_LEVELS = {
  hull: [1000, 1150, 1300, 1450, 1600],
  beamMounts: [3, 3, 4, 4, 5],
  beamDmg: [25, 29, 30, 34, 36],
  launchers: [2, 3, 3, 4, 4],
  missileDmg: [34, 36, 40, 42, 46],
  ammo: [6, 7, 7, 8, 9],
  shieldGens: [3, 3, 4, 4, 5],
  shieldAbsorb: [55, 58, 60, 63, 66],
  pdShots: [1, 1, 2, 2, 3],
  pdPassive: [15, 20, 25, 30, 35],
} as const;

const BASE: ShipLoadout = {
  hull: 1000,
  beamMounts: 3,
  beamDmg: 25,
  launchers: 2,
  missileDmg: 34,
  ammo: 6,
  cooldown: 1,
  shieldGens: 3,
  shieldAbsorb: 55,
  pdShots: 1,
  pdPassive: 15,
  drive: 0,
};

const QUIET: Doctrine = {
  shield: 3,
  spike: 5,
  missileEn: 4,
  pdOnArrival: 0,
  missileGate: -1,
  targets: [1, 2, 4],
  adaptive: 0,
  feintPct: 0,
};

const { SHIELDS, BEAM, MISSILES, DRIVE } = SYSTEM;

/** The eight enemy classes at tier 1. Each is a different spend of roughly the same power. */
export const ENEMY_CLASSES: readonly EnemyClass[] = [
  {
    name: 'Gunship',
    blurb: 'All beams and no missile bay. It strips shields, then burns the rest.',
    loadout: {
      ...BASE,
      beamMounts: 5,
      beamDmg: 22,
      launchers: 0,
      shieldGens: 2,
      shieldAbsorb: 50,
      pdPassive: 10,
    },
    doctrine: {
      ...QUIET,
      shield: 2,
      spike: 2,
      missileEn: 0,
      adaptive: 1,
      targets: [SHIELDS, BEAM, 4],
    },
    bounty: 600,
    salvage: ['Fe', 'Cr', 'W'],
  },
  {
    name: 'Rocket Barge',
    blurb: 'Five launchers and thin shields. It raises shields when your missiles are inbound.',
    loadout: {
      ...BASE,
      hull: 950,
      beamMounts: 1,
      beamDmg: 22,
      launchers: 5,
      missileDmg: 42,
      ammo: 10,
      shieldGens: 2,
      shieldAbsorb: 45,
      pdPassive: 10,
    },
    doctrine: { ...QUIET, shield: 2, spike: 6, missileEn: 8, targets: [MISSILES, 4], feintPct: 10 },
    bounty: 850,
    salvage: ['Cu', 'Al', 'Zn'],
  },
  {
    name: 'Lance Frigate',
    blurb: 'Many beam mounts. It breaks your shields first, then dumps its missiles.',
    loadout: {
      ...BASE,
      beamMounts: 4,
      beamDmg: 24,
      launchers: 2,
      missileDmg: 30,
      ammo: 3,
      shieldGens: 2,
      shieldAbsorb: 50,
      pdPassive: 10,
    },
    doctrine: {
      ...QUIET,
      shield: 2,
      spike: 4,
      missileEn: 4,
      missileGate: SHIELDS,
      adaptive: 1,
      targets: [SHIELDS, 4],
    },
    bounty: 900,
    salvage: ['Ti', 'Ni', 'Co'],
  },
  {
    name: 'Bulwark',
    blurb: 'Huge shields and weak guns. It grinds you down and takes few risks.',
    loadout: {
      ...BASE,
      hull: 1200,
      beamMounts: 3,
      beamDmg: 26,
      launchers: 1,
      missileDmg: 30,
      ammo: 4,
      shieldGens: 5,
      shieldAbsorb: 65,
    },
    doctrine: {
      ...QUIET,
      shield: 6,
      spike: 8,
      missileEn: 2,
      pdOnArrival: 1,
      targets: [BEAM, MISSILES, 4],
    },
    bounty: 650,
    salvage: ['Pb', 'Mo', 'Sn'],
  },
  {
    name: 'Picket',
    blurb: 'Heavy point defense. Missiles are a poor bet against it, so bring beams.',
    loadout: { ...BASE, launchers: 1, missileDmg: 30, ammo: 4, pdShots: 3, pdPassive: 40 },
    doctrine: {
      ...QUIET,
      spike: 5,
      missileEn: 3,
      pdOnArrival: 1,
      adaptive: 1,
      targets: [MISSILES, BEAM, 4],
    },
    bounty: 700,
    salvage: ['Ag', 'Si', 'Ge'],
  },
  {
    name: 'Marauder',
    blurb: 'A balanced raider that reads your last orders and answers them.',
    loadout: BASE,
    doctrine: { ...QUIET, pdOnArrival: 1, adaptive: 1, feintPct: 25, targets: [BEAM, MISSILES, 4] },
    bounty: 800,
    salvage: ['Au', 'Pd', 'Ru'],
  },
  {
    name: 'Sniper',
    blurb: 'It disables your weapons first, then your drive, and makes you strike your colours.',
    loadout: {
      ...BASE,
      hull: 950,
      beamDmg: 24,
      launchers: 3,
      missileDmg: 36,
      ammo: 5,
      shieldGens: 2,
      shieldAbsorb: 50,
      pdPassive: 10,
    },
    doctrine: {
      ...QUIET,
      spike: 4,
      missileEn: 3,
      feintPct: 20,
      adaptive: 1,
      targets: [BEAM, MISSILES, DRIVE, SHIELDS, 4],
    },
    bounty: 1000,
    salvage: ['Pt', 'Ir', 'Os'],
  },
  {
    name: 'Warden',
    blurb: 'It shoots your jump drive first, so nobody leaves.',
    loadout: {
      ...BASE,
      hull: 1100,
      beamMounts: 4,
      launchers: 1,
      missileDmg: 30,
      ammo: 3,
    },
    doctrine: { ...QUIET, spike: 4, missileEn: 2, adaptive: 1, targets: [DRIVE, BEAM, 4] },
    bounty: 750,
    salvage: ['Re', 'Ta', 'Nb'],
  },
];

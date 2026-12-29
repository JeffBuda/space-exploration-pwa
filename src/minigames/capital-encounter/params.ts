import { paramSpec, type ParamSpec } from '@/engine/minigames/params';
import { CAPITAL_ENCOUNTER, ENEMY_CLASSES, LEVEL_MAX } from './constants';

const { TURN_CAP, CEILING_MINUTES } = CAPITAL_ENCOUNTER;

/** Every value that decides how hard the fight is; the class and level tables are content, these are the knobs. */
export const CAPITAL_ENCOUNTER_PARAMS: readonly ParamSpec[] = [
  paramSpec(
    'turnCap',
    'Turn limit',
    'turns',
    TURN_CAP.MIN,
    TURN_CAP.MAX,
    TURN_CAP.DEFAULT,
    'A higher value gives more turns before the fight is decided on points.'
  ),
  paramSpec(
    'ceilingMinutes',
    'Walk-away limit',
    'min',
    CEILING_MINUTES.MIN,
    CEILING_MINUTES.MAX,
    CEILING_MINUTES.DEFAULT,
    'A higher value lets a fight run longer before the crew abandons it.'
  ),
  paramSpec(
    'enemyClass',
    'Enemy class (0 = seeded)',
    'class',
    0,
    ENEMY_CLASSES.length,
    0,
    'A value above 0 pins one enemy class instead of the seeded pick.'
  ),
  paramSpec(
    'enemyTier',
    'Enemy tier',
    'tier',
    1,
    LEVEL_MAX,
    1,
    'A higher value gives the enemy more hull, damage, shields and point defense.'
  ),
  paramSpec(
    'playerHull',
    'Your hull level',
    'level',
    1,
    LEVEL_MAX,
    1,
    'A higher value gives your ship more hull.'
  ),
  paramSpec(
    'playerBeam',
    'Your beam level',
    'level',
    1,
    LEVEL_MAX,
    1,
    'A higher value gives you more beam mounts and damage.'
  ),
  paramSpec(
    'playerMissile',
    'Your missile level',
    'level',
    1,
    LEVEL_MAX,
    1,
    'A higher value gives you more launchers, ammo and missile damage.'
  ),
  paramSpec(
    'playerShield',
    'Your shield level',
    'level',
    1,
    LEVEL_MAX,
    1,
    'A higher value gives you more shield generators and absorption.'
  ),
  paramSpec(
    'playerPd',
    'Your point-defense level',
    'level',
    1,
    LEVEL_MAX,
    1,
    'A higher value gives you more point-defense shots and a better passive chance.'
  ),
  paramSpec(
    'beamDamagePct',
    'Beam damage',
    '%',
    50,
    200,
    100,
    'A higher value makes every beam hit harder, for both ships.'
  ),
  paramSpec(
    'missileDamagePct',
    'Missile damage',
    '%',
    50,
    200,
    100,
    'A higher value makes every missile hit harder, for both ships.'
  ),
  paramSpec(
    'shieldAbsorbPct',
    'Shield strength',
    '%',
    50,
    150,
    100,
    'A higher value makes shields stop more damage, for both ships.'
  ),
  paramSpec(
    'missileBypassPct',
    'Missile shield bypass',
    '%',
    0,
    100,
    60,
    'A higher value lets more missile damage ignore shields.'
  ),
  paramSpec(
    'beamShieldPct',
    'Beam damage to shields',
    '%',
    50,
    200,
    160,
    'A higher value makes beams that target shields strip them faster.'
  ),
  paramSpec(
    'pdPassivePct',
    'Passive point defense',
    '%',
    0,
    200,
    100,
    'A higher value shoots down more missiles without orders, for both ships.'
  ),
  paramSpec(
    'pdActivePct',
    'Active point defense',
    '%',
    0,
    100,
    70,
    'A higher value adds more chance to each missile an active point defense engages.'
  ),
  paramSpec(
    'subsystemHpPct',
    'System hit points',
    '% of hull',
    15,
    60,
    25,
    'A higher value makes each system harder to knock offline.'
  ),
  paramSpec(
    'hullLeakPct',
    'Hull leak',
    '%',
    0,
    50,
    25,
    'A higher value sends more of a system shot through to the hull.'
  ),
  paramSpec(
    'pdCost',
    'Point defense cost',
    'EN',
    1,
    4,
    2,
    'A higher value leaves less EN for the dials when point defense is on.'
  ),
  paramSpec(
    'repairCost',
    'Repair cost',
    'EN',
    1,
    5,
    3,
    'A higher value makes a jury-rig repair take more of the reactor.'
  ),
  paramSpec(
    'repairHpPct',
    'Repair restores',
    '% of system',
    10,
    50,
    25,
    'A higher value brings a repaired system back with more hit points.'
  ),
  paramSpec(
    'spoolCost',
    'Jump spool cost',
    'EN',
    1,
    5,
    3,
    'A higher value makes charging the jump drive take more of the reactor.'
  ),
  paramSpec(
    'spoolTurns',
    'Jump spool turns',
    'turns',
    1,
    4,
    2,
    'A higher value needs more turns of charging before the ship jumps.'
  ),
  paramSpec(
    'missileFlightTurns',
    'Missile flight',
    'turns',
    1,
    3,
    2,
    'A higher value gives the defender more warning before a missile lands.'
  ),
  paramSpec(
    'surrenderTurns',
    'Surrender after',
    'turns',
    1,
    4,
    2,
    'A higher value gives a disarmed ship more turns to repair before it strikes its colours.'
  ),
];

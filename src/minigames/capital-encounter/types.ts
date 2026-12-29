/** Leaf types for Capital Encounter. Hit points are whole numbers; a ship's hull may dip below 0 so a double kill can be told apart. */

/** Which ship: 0 is the player, 1 is the enemy. */
export type Side = 0 | 1;

/** The hardware of one ship. Mounts, launchers and generators each take up to 2 EN a turn. */
export interface ShipLoadout {
  readonly hull: number;
  readonly beamMounts: number;
  /** Hull points one EN of beam deals. */
  readonly beamDmg: number;
  readonly launchers: number;
  /** Hull points one EN of missile deals on impact. */
  readonly missileDmg: number;
  readonly ammo: number;
  /** Turns a bay waits after a launch before it may launch again. */
  readonly cooldown: number;
  readonly shieldGens: number;
  /** Percent of damage stopped by 5 EN of shields. */
  readonly shieldAbsorb: number;
  /** Missiles the active point defense can engage in one turn. */
  readonly pdShots: number;
  /** Percent chance that any arriving missile is shot down without orders. */
  readonly pdPassive: number;
  /** 1 when the ship can jump away; only the player's can. */
  readonly drive: number;
}

/** How an enemy ship chooses its orders: data read by one generic planner. */
export interface Doctrine {
  /** EN to shields in a quiet turn. */
  readonly shield: number;
  /** EN to shields when a missile arrives next turn. */
  readonly spike: number;
  /** EN to a missile salvo when one can launch; 0 never launches. */
  readonly missileEn: number;
  /** Switches point defense on when a missile arrives next turn. */
  readonly pdOnArrival: number;
  /** A launch waits until this system of the foe is offline; -1 means no wait. */
  readonly missileGate: number;
  /** Target priority: the first system still online, with the hull as the last resort. */
  readonly targets: readonly number[];
  /** Reads the foe's last orders: more missiles against a turtle, more shields against a rush. */
  readonly adaptive: number;
  /** Percent of turns the tell points at the wrong channel. */
  readonly feintPct: number;
}

export interface EnemyClass {
  readonly name: string;
  /** One line for the Instructions screen. */
  readonly blurb: string;
  readonly loadout: ShipLoadout;
  readonly doctrine: Doctrine;
  /** Credits a kill pays at tier 1; a higher tier multiplies it. */
  readonly bounty: number;
  /** Element symbols the wreck can yield. */
  readonly salvage: readonly string[];
}

/** One turn's orders. EN are whole numbers; `repair` is a system number plus one, 0 for none. */
export interface Orders {
  readonly shield: number;
  readonly beam: number;
  readonly missile: number;
  readonly pd: number;
  readonly spool: number;
  readonly repair: number;
  /** A system number, or 4 for the hull. */
  readonly target: number;
}

export interface CapitalEncounterConfig {
  readonly classIndex: number;
  readonly tier: number;
  readonly player: ShipLoadout;
  readonly enemy: ShipLoadout;
  readonly doctrine: Doctrine;
  readonly turnCap: number;
  readonly ceilingSteps: number;
  /** Turns from launch to impact; 1 lands the same turn. */
  readonly flight: number;
  readonly bypassPct: number;
  readonly beamShieldPct: number;
  readonly leakPct: number;
  readonly subHpPct: number;
  readonly pdActivePct: number;
  readonly pdCost: number;
  readonly repairCost: number;
  readonly repairPct: number;
  readonly spoolCost: number;
  readonly spoolTurns: number;
  readonly surrenderTurns: number;
  readonly seed: number;
}

export type CapitalEncounterMode =
  | 'ORDERS'
  | 'VICTORY'
  | 'POINTS_WIN'
  | 'DESTROYED'
  | 'STRUCK'
  | 'ESCAPED'
  | 'POINTS_LOSS'
  | 'ABANDONED';

export interface ShipState {
  readonly hull: number;
  /** Hit points of shields, beam, missiles and drive; 0 is offline. */
  readonly sys: readonly number[];
  readonly ammo: number;
  readonly cooldown: number;
  /** Consecutive turns spent charging the jump drive. */
  readonly spool: number;
  /** EN the ship put into shields in the latest turn. */
  readonly shieldEn: number;
  /** Consecutive turns without a working weapon or a missile in flight. */
  readonly disarmed: number;
}

export interface Missile {
  readonly owner: Side;
  readonly target: number;
  readonly dmg: number;
  /** Turns left before impact; at 1 it lands in the next turn. */
  readonly eta: number;
}

/** What the latest turn revealed: both ships' orders as they were carried out. */
export interface TurnRecord {
  readonly player: Orders;
  readonly enemy: Orders;
  /** Missiles shot down by the player's point defense, then by the enemy's. */
  readonly shotDown: readonly number[];
  /** Hull points the player lost in the turn, then the enemy. */
  readonly hullLost: readonly number[];
  /** Per ship, a bit for each system knocked offline in the turn. */
  readonly downed: readonly number[];
  /** Per ship, a bit for each system a repair brought back in the turn. */
  readonly restored: readonly number[];
}

export interface CapitalEncounterSimState {
  readonly mode: CapitalEncounterMode;
  /** Fixed steps run so far, thinking time included. */
  readonly step: number;
  /** Turns resolved so far. */
  readonly turn: number;
  /** The player's ship, then the enemy's. */
  readonly ships: readonly ShipState[];
  readonly missiles: readonly Missile[];
  readonly rng: number;
  /** The enemy's orders for the coming turn, decided before the player commits. */
  readonly plan: Orders;
  /** What the enemy's capacitors show: 0 none, 1 beam, 2 missiles, 3 shields. */
  readonly tell: number;
  readonly last: TurnRecord;
}

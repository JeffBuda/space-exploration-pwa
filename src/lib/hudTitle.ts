/** Phase identifier (engine GamePhase union; kept structural to avoid a lib→engine cycle). */
type GamePhase = string;

/** Minimal slice of game state needed to title the Top HUD. */
export interface HudTitleContext {
  readonly gamePhase: GamePhase;
  /** Display name of the current location / system. */
  readonly locationName: string;
  /** Display name of the hop origin (when mid-hop). */
  readonly hopFromName?: string;
  /** Display name of the hop destination (when mid-hop). */
  readonly hopToName?: string;
  /** Display name of the planet or moon the ship is orbiting or mining. */
  readonly bodyName?: string;
  /** The title of the game on the MINIGAME screen, from that game's UI. */
  readonly minigameTitle?: string;
  /** Why the run ended, when the phase is END_GAME. */
  readonly endGameOutcome?: string | null;
}

const STATIC_TITLES: Readonly<Record<string, string>> = {
  STAR_SYSTEM_HUB: 'Star System Hub',
  SPACEPORT_JOB_BOARD: 'Job Board',
  SPACEPORT_BANK: 'Spaceport Bank',
  END_GAME: 'Victory',
  INSTALL_GATE: 'Mission Brief',
};

/** Active screen / game-state title shown in the Top HUD. Pure. */
export function resolveHudTitle(ctx: HudTitleContext): string {
  if (ctx.gamePhase === 'END_GAME') {
    return ctx.endGameOutcome === 'BANKRUPTCY' ? 'Bankrupt' : 'Victory';
  }
  const fixed = STATIC_TITLES[ctx.gamePhase];
  if (fixed) return fixed;
  const dest = ctx.hopToName ?? ctx.locationName;
  switch (ctx.gamePhase) {
    case 'SPACEPORT_WELCOME':
    case 'SPACEPORT_MARKET':
      return `In Spaceport ${ctx.locationName}`;
    case 'ORBITING_BODY':
      return `Orbiting ${ctx.bodyName ?? 'Body'}`;
    case 'LANDED_MINING':
      return `Mining on ${ctx.bodyName ?? 'Surface'}`;
    case 'IN_TRANSIT':
      return `Traveling ${ctx.hopFromName ?? ctx.locationName} → ${dest}`;
    case 'MINIGAME':
      return ctx.minigameTitle ?? 'Minigame';
    case 'PIRATE_LOSS':
      return 'Cargo Lost';
    default:
      return ctx.locationName;
  }
}

/**
 * Display value for the HUD energy readout. Engine energy is a live float
 * (solar regen ticks), so show whole EN, rounded down: the HUD never promises
 * more energy than the player can spend. Engine state is left untouched.
 */
export function formatHudEnergy(energy: number): number {
  return Math.max(0, Math.floor(energy + 1e-9));
}

/** Phase identifier (engine GamePhase union; kept structural to avoid a lib→engine cycle). */
type GamePhase = string;

/** Player-facing names for the engine's phase ids (state changes in the Log). */
const PHASE_LABELS: Readonly<Record<string, string>> = {
  INSTALL_GATE: 'Install',
  STAR_SYSTEM_HUB: 'Star System',
  SPACEPORT_WELCOME: 'Spaceport',
  SPACEPORT_MARKET: 'Market',
  SPACEPORT_JOB_BOARD: 'Job Board',
  IN_TRANSIT: 'Warp',
  PIRATE_ENCOUNTER: 'Pirate Ambush',
  PIRATE_LOSS: 'Pirate Raid',
  ORBITING_BODY: 'Orbit',
  LANDING_APPROACH: 'Descent',
  MINING_PROBE_LANDER: 'Landing',
  MINIGAME: 'Minigame',
  LANDED_MINING: 'Mining',
  CODEX_VICTORY: 'Victory',
};

/** "STAR_SYSTEM_HUB" → "Star System"; unknown ids are title-cased rather than shown raw. */
export function prettyPhase(phase: GamePhase): string {
  return (
    PHASE_LABELS[phase] ??
    phase
      .toLowerCase()
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  );
}

/** "Star System → Orbit" for a change of phase, or just the phase name when it stayed put. */
export function describePhaseChange(from: GamePhase, to: GamePhase): string {
  return from === to ? prettyPhase(to) : `${prettyPhase(from)} → ${prettyPhase(to)}`;
}

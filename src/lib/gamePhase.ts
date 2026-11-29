/**
 * Canonical game phases for the Space Exploration Idle PWA.
 * Maps the 12 Storybook states (Section 9 of the Design Bible) to the
 * internal phase union. `ORBITING_BODY` / `BODY_SCANNING` and
 * `LANDING_APPROACH` / `BODY_LANDING` are grouped pairs per the spec.
 */
export type GamePhase =
  | 'INSTALL_GATE'
  | 'WELCOME_BRIEFING'
  | 'STAR_SYSTEM_HUB'
  | 'SPACEPORT_WELCOME'
  | 'SPACEPORT_MARKET'
  | 'IN_TRANSIT'
  | 'ORBITING_BODY'
  | 'BODY_SCANNING'
  | 'LANDING_APPROACH'
  | 'BODY_LANDING'
  | 'LANDED_MINING'
  | 'PIRATE_ENCOUNTER'
  | 'PIRATE_LOSS'
  | 'CODEX_VICTORY';

/** The 12 canonical Storybook states, in display order. */
export interface StoryStateDef {
  /** Story export name, e.g. `03_StarSystemHub`. */
  exportName: string;
  /** Internal phase(s) this story demonstrates. */
  phases: GamePhase[];
  /** Human label for docs. */
  label: string;
}

export const STORY_STATES: readonly StoryStateDef[] = [
  { exportName: '01_InstallGate', phases: ['INSTALL_GATE'], label: 'Install Gate' },
  { exportName: '02_WelcomeBriefing', phases: ['WELCOME_BRIEFING'], label: 'Welcome Briefing' },
  { exportName: '03_StarSystemHub', phases: ['STAR_SYSTEM_HUB'], label: 'Star System Hub' },
  { exportName: '04_SpaceportWelcome', phases: ['SPACEPORT_WELCOME'], label: 'Spaceport Welcome' },
  { exportName: '05_SpaceportMarket', phases: ['SPACEPORT_MARKET'], label: 'Spaceport Market' },
  { exportName: '06_InTransit', phases: ['IN_TRANSIT'], label: 'In Transit' },
  {
    exportName: '07_OrbitingBodyAndScanning',
    phases: ['ORBITING_BODY', 'BODY_SCANNING'],
    label: 'Orbiting Body & Scanning',
  },
  {
    exportName: '08_LandingApproachAndHazard',
    phases: ['LANDING_APPROACH', 'BODY_LANDING'],
    label: 'Landing Approach & Hazard',
  },
  { exportName: '09_LandedMining', phases: ['LANDED_MINING'], label: 'Landed Mining' },
  { exportName: '10_PirateEncounter', phases: ['PIRATE_ENCOUNTER'], label: 'Pirate Encounter' },
  { exportName: '11_PirateLoss', phases: ['PIRATE_LOSS'], label: 'Pirate Loss' },
  { exportName: '12_CodexVictory', phases: ['CODEX_VICTORY'], label: 'Codex Victory' },
];

/** Pre-game gates hide the Top StatusBar. */
export function isPreGameGate(phase: GamePhase): boolean {
  return phase === 'INSTALL_GATE' || phase === 'WELCOME_BRIEFING';
}

/** Full-screen blocking states hide the bottom drawer's peek tab bar. */
export function isBlockingPhase(phase: GamePhase): boolean {
  return (
    phase === 'PIRATE_ENCOUNTER' ||
    phase === 'PIRATE_LOSS' ||
    phase === 'CODEX_VICTORY' ||
    phase === 'INSTALL_GATE' ||
    phase === 'WELCOME_BRIEFING'
  );
}

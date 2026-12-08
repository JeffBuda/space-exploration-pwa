import { lookup } from '@/lib/records';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';

/** Slice of game state the help bar reads. */
export type HelpTextState = Pick<
  GameState,
  | 'gamePhase'
  | 'currentLocationId'
  | 'universeNodes'
  | 'activeRoute'
  | 'selectedBodyId'
  | 'scannedBodyIds'
  | 'miningElement'
>;

function hubHelp(state: HelpTextState): string {
  const hasSpaceport = lookup(state.universeNodes, state.currentLocationId)?.hasSpaceport ?? false;
  const parts = ['Star system. Tap a body, then Scan it.'];
  if (hasSpaceport) parts.push('Back to Spaceport to trade.');
  parts.push(
    state.activeRoute.length > 0 ? 'Continue Route to depart.' : 'Open Star Chart to plot a route.'
  );
  return parts.join(' ');
}

function spaceportHelp(state: HelpTextState): string {
  const base = 'Spaceport. Enter the market to trade, or Undock to leave for orbit.';
  return state.activeRoute.length > 0 ? `${base} Continue Route to depart.` : base;
}

function orbitingHelp(state: HelpTextState): string {
  const scanned =
    state.selectedBodyId !== null && state.scannedBodyIds.includes(state.selectedBodyId);
  return scanned
    ? 'Scan complete. Tap Land to descend, or Back to System.'
    : 'Scanning. Tap Accelerate Scan to speed it up, or Back to System.';
}

function miningHelp(state: HelpTextState): string {
  return state.miningElement === null
    ? 'On the surface. Pick an element to mine, then Take Off when done.'
    : 'Mining. Tap to accelerate and fill your cargo faster, then Take Off.';
}

const fixed = (text: string) => () => text;

/** One help line per phase; `Record<GamePhase, …>` keeps it exhaustive at compile time. */
const HELP_BY_PHASE: Readonly<Record<GamePhase, (state: HelpTextState) => string>> = {
  INSTALL_GATE: fixed('Add the game to your Home Screen to play. Later skips this for now.'),
  STAR_SYSTEM_HUB: hubHelp,
  SPACEPORT_WELCOME: spaceportHelp,
  SPACEPORT_MARKET: fixed('Market. Set units per trade, then Buy or Sell an element or probe.'),
  SPACEPORT_JOB_BOARD: fixed(
    'Job Board. Tap a listing to review it, then Accept Contract (deposit due now). Deliver at the destination before time runs out.'
  ),
  IN_TRANSIT: fixed('Warping. Tap Go Faster to speed the hop, or Emergency drop to leave it.'),
  PIRATE_ENCOUNTER: fixed(
    'Pirate ambush! Slide Jammer frequency and period onto the red signal in 10s, or Roll d100 (50+ evades).'
  ),
  PIRATE_LOSS: fixed('Pirates took some cargo. Continue Transit to resume your hop.'),
  ORBITING_BODY: orbitingHelp,
  LANDING_APPROACH: fixed('Descending. Tap Land to speed it up, Abort Descent, or Leave.'),
  MINING_PROBE_LANDER: fixed(
    'Fly the probe onto a flat pad, or take the d100 roll instead. A crash returns you to orbit at an energy cost.'
  ),
  LANDED_MINING: miningHelp,
  CODEX_VICTORY: fixed('Codex complete! Keep exploring in Endless Play, or start a new run.'),
};

/**
 * Concise, read-only help for the current screen: what it is and what its
 * call-to-action buttons do. Pure — derived only from game state. Returns ''
 * for a phase it has no copy for, which keeps the help bar hidden.
 */
export function resolveHelpText(state: HelpTextState): string {
  const help = HELP_BY_PHASE[state.gamePhase] as ((s: HelpTextState) => string) | undefined;
  return help ? help(state) : '';
}

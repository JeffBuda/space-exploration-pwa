import type { PendingMinigameResult } from '@/engine/minigames/minigame.types';
import type { StatusTone } from '@/components/elements/StatusBadge';
import type { MinigameResultView } from '@/components/game/MinigameResultDock';
import { presentationOf } from '@/game/minigamePresentation';

export type { MinigameResultView };

const ORIGIN_LABELS: Readonly<Record<string, string>> = {
  INSTALL_GATE: 'the mission brief',
  STAR_SYSTEM_HUB: 'the star system hub',
  SPACEPORT_WELCOME: 'the spaceport',
  SPACEPORT_MARKET: 'the spaceport market',
  SPACEPORT_JOB_BOARD: 'the job board',
  IN_TRANSIT: 'your transit',
  ORBITING_BODY: 'your ship at the body',
  LANDED_MINING: 'the surface you left',
  PIRATE_LOSS: 'your transit',
  CODEX_VICTORY: 'the codex',
};

function originLabel(origin: string): string {
  return ORIGIN_LABELS[origin] ?? 'the screen you came from';
}

/**
 * Words the held result for the acknowledgement dock: the engine has parked the
 * verdict in `pendingResult` and applies it only on acknowledgement, so this is
 * the player's way back — no chat command required.
 */
export function minigameResultView(pending: PendingMinigameResult): MinigameResultView {
  const { result, outcome, practice } = pending;
  const title = presentationOf(result.kind)?.title ?? result.kind;
  const assisted = outcome.assisted === true;
  const faulted = result.finalMode === 'FAULT';
  const tone: StatusTone = faulted ? 'caution' : result.won ? 'success' : 'danger';
  const verdict = result.won ? 'you made it' : 'not this time';
  const headline = faulted
    ? `${title} couldn't run — the d100 assist decided.`
    : assisted
      ? `${title}: ${verdict}, by d100 roll.`
      : `${title}: ${verdict}.`;
  const detail = practice
    ? `Practice run — nothing was spent or applied. Continue returns you to ${originLabel(practice.origin)}.`
    : 'Continue settles this result.';
  return { title, headline, tone, detail };
}

/** The screens of the games, one group per game. The shell imports a game's UI only through this file. */
import type { ComponentType } from 'react';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameKind, RunSetup } from '@/engine/minigames/minigame.types';
import { PirateEncounterContainer } from '@/minigames/signal-jammer/ui/PirateEncounterContainer';
import { PirateScreenActionDock } from '@/minigames/signal-jammer/ui/PirateScreen';
import { LanderContainer } from '@/minigames/mining-probe-lander/ui/LanderContainer';
import { MiningProbeLanderActionDock } from '@/minigames/mining-probe-lander/ui/MiningProbeLanderScreen';
export { describeLostLanding } from '@/minigames/mining-probe-lander/ui/landerView';

/** What the shell needs to show a game on the shared MINIGAME screen. */
export interface MinigameUi {
  /** The HUD title while the game is on screen. */
  readonly title: string;
  /** `bodyName` and `safety` describe the body the ship is at; a game with no use for them ignores them. */
  readonly Container: ComponentType<{
    runKey: string;
    dispatch: GameDispatch;
    setup?: RunSetup;
    stakes: string;
    bodyName: string;
    safety: 'Safe' | 'Unsafe';
  }>;
  /** The action dock under the game: call it off, or take the d100 instead of playing. */
  readonly Dock: ComponentType<{ onAcceptD100Roll: () => void; onAbort: () => void }>;
}

/** The screens of the games that have moved onto the shared MINIGAME phase, by kind. */
export const MINIGAME_UIS: Readonly<Partial<Record<MinigameKind, MinigameUi>>> = {
  SIGNAL_JAMMER: {
    title: 'Pirate Ambush',
    Container: PirateEncounterContainer,
    Dock: PirateScreenActionDock,
  },
  MINING_PROBE_LANDER: {
    title: 'Mining Probe Lander',
    Container: LanderContainer,
    Dock: MiningProbeLanderActionDock,
  },
};

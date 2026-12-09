/** The screens of the games, one group per game. The shell imports a game's UI only through this file. */
import type { MinigameKind } from '@/engine/minigames/minigame.types';
import type { MinigameUi } from '@/minigames/host/hostTypes';
import { SIGNAL_JAMMER_UI } from '@/minigames/signal-jammer/ui/signalJammerUi';
import { LanderContainer } from '@/minigames/mining-probe-lander/ui/LanderContainer';
import { MiningProbeLanderActionDock } from '@/minigames/mining-probe-lander/ui/MiningProbeLanderScreen';
export { describeLostLanding } from '@/minigames/mining-probe-lander/ui/landerView';

/** The screens of the games, by kind. */
export const MINIGAME_UIS: Readonly<Partial<Record<MinigameKind, MinigameUi>>> = {
  SIGNAL_JAMMER: SIGNAL_JAMMER_UI,
  MINING_PROBE_LANDER: {
    Container: LanderContainer,
    Dock: MiningProbeLanderActionDock,
  },
};

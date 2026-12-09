/** The screens of the games, one group per game. The shell imports a game's UI only through this file. */
export { PirateEncounterContainer } from '@/minigames/signal-jammer/ui/PirateEncounterContainer';
export { PirateScreenActionDock } from '@/minigames/signal-jammer/ui/PirateScreen';
export { LanderContainer } from '@/minigames/mining-probe-lander/ui/LanderContainer';
export { MiningProbeLanderActionDock } from '@/minigames/mining-probe-lander/ui/MiningProbeLanderScreen';
export {
  describeLostLanding,
  isLanderContextFor,
} from '@/minigames/mining-probe-lander/ui/landerView';

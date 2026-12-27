import type { ColonyGuideTier } from '@/components/screens/ColonyGuideSheet';
import { colonyPayoutAtTier, tierTimeSeconds } from '@/engine/colony';
import type { GameState } from '@/engine/gameStateMachine';

/** The tiers the colony guide spells out: enough to show the doubling without a wall of numbers. */
const GUIDE_TIER_COUNT = 5;

/** The first tiers of the build schedule with what a colony locked in at each pays an hour right now. */
export function colonyGuideTiers(state: GameState): readonly ColonyGuideTier[] {
  return Array.from({ length: GUIDE_TIER_COUNT }, (_, index) => {
    const tier = index + 1;
    return {
      tier,
      buildSeconds: tierTimeSeconds(tier),
      hourlyPayoutCr: colonyPayoutAtTier(state, tier),
    };
  });
}

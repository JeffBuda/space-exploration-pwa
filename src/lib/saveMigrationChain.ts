/** The ordered save migrations that bring any stored run up to the current shape. */
import { withAutobotDefaults } from '@/lib/autobotSave';
import { withPybotDefaults } from '@/lib/pybotSave';
import { LEGACY_PHASES, MINIGAME_KINDS } from '@/game/minigameKinds';
import {
  withContractDefaults,
  withDepartedDestination,
  withDescentRemoved,
  withDiscoveryDefaults,
  withFinancialDefaults,
  withLaneIntelDefaults,
  withPirateDefaults,
  withPortMarketDefaults,
  withProbeDefaults,
  withScanTimerRemoved,
} from '@/lib/saveMigrations';
import { withTutorialDefaults } from '@/lib/saveMigrations.tutorial';

/** Bring a save from any earlier shape up to the current one. */
export function migrateSave(state: unknown): unknown {
  const earlier = withDepartedDestination(withProbeDefaults(withContractDefaults(state)));
  return withPybotDefaults(
    withTutorialDefaults(
      withPortMarketDefaults(
        withAutobotDefaults(
          withFinancialDefaults(
            withScanTimerRemoved(
              withDescentRemoved(
                withLaneIntelDefaults(
                  withDiscoveryDefaults(withPirateDefaults(earlier, MINIGAME_KINDS, LEGACY_PHASES))
                )
              )
            )
          )
        )
      )
    )
  );
}

/** The ordered save migrations that bring any stored run up to the current shape. */
import { withHackBotDefaults } from '@/lib/saveMigrations.hackBots';
import { withPybotDefaults } from '@/lib/pybotSave';
import { LEGACY_PHASES, MINIGAME_KINDS } from '@/game/minigameKinds';
import {
  withAutobotRemoved,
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
import { withSafetyAndHintsRemoved } from '@/lib/saveMigrations.retiredWorldFields';
import { withTutorialDefaults } from '@/lib/saveMigrations.tutorial';

/** Bring a save from any earlier shape up to the current one. */
export function migrateSave(state: unknown): unknown {
  const earlier = withDepartedDestination(withProbeDefaults(withContractDefaults(state)));
  return withSafetyAndHintsRemoved(
    withHackBotDefaults(
      withPybotDefaults(
        withTutorialDefaults(
          withPortMarketDefaults(
            withAutobotRemoved(
              withFinancialDefaults(
                withScanTimerRemoved(
                  withDescentRemoved(
                    withLaneIntelDefaults(
                      withDiscoveryDefaults(
                        withPirateDefaults(earlier, MINIGAME_KINDS, LEGACY_PHASES)
                      )
                    )
                  )
                )
              )
            )
          )
        )
      )
    )
  );
}

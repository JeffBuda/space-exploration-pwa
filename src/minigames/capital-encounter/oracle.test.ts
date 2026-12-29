import { describe, expect, it } from 'vitest';
import { replay } from '@/engine/minigames/replay';
import { capitalEncounterConfigFor } from './config';
import { CAPITAL_ENCOUNTER, ENEMY_CLASSES } from './constants';
import { solveCapitalEncounter } from './oracle';
import { CAPITAL_ENCOUNTER_SIM, encodeOrders } from './sim';

describe('the oracle', () => {
  it.each(ENEMY_CLASSES.map((cls, i) => [cls.name, i + 1] as const))(
    'beats the %s on several keys, one order per turn, spaced out',
    (_name, enemyClass) => {
      Array.from({ length: 6 }, (_, k) => `oracle::${String(enemyClass)}::${String(k)}`).forEach(
        (key) => {
          const config = capitalEncounterConfigFor(key, { enemyClass });
          const log = solveCapitalEncounter(config);
          expect(log.length).toBeLessThanOrEqual(config.turnCap);
          log.forEach((planned, i) => {
            expect(planned.step).toBe(i * CAPITAL_ENCOUNTER.ORACLE_SPACING_STEPS);
          });
          const verdict = replay(CAPITAL_ENCOUNTER_SIM, config, {
            steps: (log.at(-1)?.step ?? 0) + 1,
            events: log.map((p) => ({ step: p.step, input: encodeOrders(p.input) })),
          });
          expect(verdict.won, key).toBe(true);
        }
      );
    }
  );
});

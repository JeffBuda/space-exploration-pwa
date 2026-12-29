import { describe, expect, it } from 'vitest';
import { walk } from '@/test/autopilotWalk';
import { scanLocalityProblem } from '@/test/scanLocality';

const STEPS = 1200;

describe('the autopilot scans only where the ship is', () => {
  it.each(['sol-prime-001', '53', '136'])(
    'charts a system from inside it and scans bodies of that system (seed %s)',
    (seed) => {
      const problems: string[] = [];
      let systemsScanned = 0;
      let bodiesScanned = 0;
      const final = walk(
        seed,
        (state, { action }, after) => {
          const problem = scanLocalityProblem(state, action, after);
          if (problem !== null) problems.push(problem);
          systemsScanned += after.scannedSystemIds.length - state.scannedSystemIds.length;
          bodiesScanned += after.scannedBodyIds.length - state.scannedBodyIds.length;
        },
        STEPS
      );
      expect(problems).toEqual([]);
      expect(systemsScanned, 'the run scanned systems, so the rule was exercised').toBeGreaterThan(
        1
      );
      expect(bodiesScanned, 'the run scanned bodies, so the rule was exercised').toBeGreaterThan(1);
      const scannedUnvisited = final.scannedSystemIds.filter(
        (id) => !final.visitedSystemIds.includes(id)
      );
      expect(scannedUnvisited, 'a system is scanned only after the ship has flown to it').toEqual(
        []
      );
    }
  );
});

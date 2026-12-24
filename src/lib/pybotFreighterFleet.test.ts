/**
 * What a whole fleet costs to catch up: a map far bigger than the fleet cap, played for the longest
 * span one advance simulates, through the real evaluator. A freighter on its generated script must
 * never reach the VM, and one on an edited script must.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { HACK_BOT_CATCH_UP_CAP_SECONDS, MAX_FREIGHTERS } from '@/engine/hackBotConstants';
import { seedHackBots } from '@/engine/hackBotSeeding';
import { advanceHackBots } from '@/engine/hackBotStepper';
import { generatePortMarkets } from '@/engine/portMarkets';
import { gridUniverse } from '@/test/gridUniverse';
import { PERF_TESTS } from '@/test/perfBudget';
import { runFreighterScript } from '@/pybot/host/freighterHost';
import { createPyBotFreighterTurnEvaluator } from './pybotFreighterRunner';

vi.mock('@/pybot/host/freighterHost', { spy: true });

const DAY = HACK_BOT_CATCH_UP_CAP_SECONDS;

function bigMapFleet(): GameState {
  const grid = gridUniverse(20, 15);
  const bots = seedHackBots({ originalSeed: 'fleet-cost', ...grid });
  return {
    ...createInitialGameState('fleet-cost'),
    ...grid,
    portMarkets: generatePortMarkets({
      originalSeed: 'fleet-cost',
      universeNodes: grid.universeNodes,
    }),
    hackBots: bots,
    gamePhase: 'STAR_SYSTEM_HUB',
    elapsedSeconds: 0,
  };
}

beforeEach(() => {
  vi.mocked(runFreighterScript).mockClear();
});

function vmRuns(): number {
  return vi.mocked(runFreighterScript).mock.calls.length;
}

describe('catching up a capped fleet on a 300-Spaceport map', () => {
  const start = bigMapFleet();

  it('plays 24 game hours without one VM run, and every freighter keeps trading', () => {
    expect(start.hackBots).toHaveLength(MAX_FREIGHTERS);
    const after = advanceHackBots(start, createPyBotFreighterTurnEvaluator(), DAY);
    expect(vmRuns()).toBe(0);
    const bots = after.hackBots ?? [];
    expect(bots.every((bot) => bot.status === 'ACTIVE')).toBe(true);
    expect(bots.every((bot) => bot.turnsRun > 0)).toBe(true);
  });

  it('still runs a hacked freighter on an edited script on the VM', () => {
    const [first, ...rest] = start.hackBots ?? [];
    expect(first).toBeDefined();
    if (first === undefined) return;
    const edited = {
      ...first,
      hijacked: true,
      armedScriptSource: 'def main():\n    return None\n',
    };
    advanceHackBots(
      { ...start, hackBots: [edited, ...rest] },
      createPyBotFreighterTurnEvaluator(),
      DAY
    );
    expect(vmRuns()).toBeGreaterThan(0);
  });

  it.runIf(PERF_TESTS)('[perf] catches up 24 game hours in under 2 seconds', () => {
    const started = performance.now();
    advanceHackBots(start, createPyBotFreighterTurnEvaluator(), DAY);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

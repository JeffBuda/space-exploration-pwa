/**
 * The AutoBot words the map pill and the status card show: what AutoBot is doing right now, and the
 * d100 rule's setting. Both read the state only.
 */
import { describe, expect, it } from 'vitest';
import { INITIAL_AUTOBOT_CHARTER } from '@/engine/autobotCharter';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { autobotActivityLabel, autobotPillView, autobotStatusRows } from './autobotView';

const stateAt = (gamePhase: GamePhase, overrides: Partial<GameState> = {}): GameState =>
  buildCopilotState({
    gamePhase,
    autobot: { ...INITIAL_AUTOBOT_CHARTER, mode: 'ACTIVE' },
    ...overrides,
  });

describe('autobotActivityLabel', () => {
  it.each([
    ['MINIGAME', {}, 'Minigame'],
    ['IN_TRANSIT', {}, 'Routing'],
    ['STAR_SYSTEM_HUB', { activeRoute: ['kepler-186'] }, 'Routing'],
    ['ORBITING_BODY', {}, 'Scanning'],
    ['STAR_SYSTEM_HUB', {}, 'Surveying'],
  ] as const)('reads %s with the route %j as %s', (phase, overrides, label) => {
    expect(autobotActivityLabel(stateAt(phase, overrides))).toBe(label);
  });

  it('reports a holding charter as holding when it is not moving', () => {
    const held = stateAt('STAR_SYSTEM_HUB', {
      autobot: { ...INITIAL_AUTOBOT_CHARTER, mode: 'HOLDING' },
    });
    expect(autobotActivityLabel(held)).toBe('Holding');
  });

  it('leads the pill detail with the activity', () => {
    const view = autobotPillView(stateAt('ORBITING_BODY'));
    expect(view?.detail.startsWith('Scanning · ')).toBe(true);
  });
});

describe('the d100 rule on the status card', () => {
  const rowValue = (state: GameState) =>
    autobotStatusRows(state).find((row) => row.label === 'Minigame d100')?.value;

  it('says it is off by default and on once the standing order is set', () => {
    expect(rowValue(stateAt('STAR_SYSTEM_HUB'))).toBe(
      'Off: AutoBot waits for you to play its minigames'
    );
    const on = stateAt('STAR_SYSTEM_HUB', {
      autobot: {
        ...INITIAL_AUTOBOT_CHARTER,
        orders: { ...INITIAL_AUTOBOT_CHARTER.orders, allowMinigameD100: true },
      },
    });
    expect(rowValue(on)).toBe('On: AutoBot rolls the d100 for its minigames');
  });
});

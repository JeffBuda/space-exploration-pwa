import { describe, expect, it } from 'vitest';
import type { GameAction } from '@/engine/gameStateMachine.types';
import { applyCaptainOverride, isPassiveAction, PASSIVE_ACTIONS } from './arbitration';
import { activatePyBot, createIdlePyBot } from './state';

const activeBot = () =>
  activatePyBot(createIdlePyBot(0), {
    scriptId: 's',
    scriptName: 's',
    source: 'def main():\n    return None\n',
    languageVersion: 1,
  });

describe('arbitration', () => {
  it('leaves ACTIVE PyBot active for every passive action', () => {
    const bot = activeBot();
    PASSIVE_ACTIONS.forEach((actionType) => {
      expect(isPassiveAction(actionType)).toBe(true);
      expect(applyCaptainOverride(bot, actionType)).toBe(bot);
    });
  });

  it.each<GameAction['type']>([
    'ENGAGE_WARP',
    'SCAN_CURRENT_SYSTEM',
    'ENTER_SPACEPORT',
    'UNDOCK_TO_ORBIT',
    'CLEAR_ROUTE',
    'PLOT_ROUTE_NODE',
    'APPROACH_LANDING',
    'TAKE_OFF',
  ])('pauses ACTIVE PyBot on manual flight action %s', (actionType) => {
    const bot = activeBot();
    expect(isPassiveAction(actionType)).toBe(false);
    expect(applyCaptainOverride(bot, actionType).mode).toBe('PAUSED');
  });

  it('leaves non-ACTIVE modes untouched', () => {
    const idle = createIdlePyBot(0);
    expect(applyCaptainOverride(idle, 'ENGAGE_WARP')).toBe(idle);
    const faulted = {
      ...activeBot(),
      mode: 'FAULT' as const,
      fault: {
        kind: 'TypeError' as const,
        message: 'x',
        line: 1,
        col: 1,
        stack: [],
        memoryKeys: [],
      },
    };
    expect(applyCaptainOverride(faulted, 'ENGAGE_WARP')).toBe(faulted);
  });
});

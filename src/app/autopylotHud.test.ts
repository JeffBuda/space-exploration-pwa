import { describe, expect, it, vi } from 'vitest';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { GameAction } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { buildAutopylotHud } from './autopylotHud';

const runningState = buildCopilotState({
  pybot: {
    ...INITIAL_PYBOT_SLICE,
    mode: 'ACTIVE',
    scriptId: 'starter-miner',
    scriptName: 'Starter Miner',
  },
});

describe('buildAutopylotHud', () => {
  it('builds no row when AutoPylot is idle', () => {
    expect(buildAutopylotHud(buildCopilotState(), vi.fn())).toBeUndefined();
  });

  it('dispatches the engine pause, resume and deactivate actions from its buttons', () => {
    const dispatched: GameAction[] = [];
    const hud = buildAutopylotHud(runningState, (action) => dispatched.push(action));
    expect(hud?.view.scriptName).toBe('Starter Miner');
    hud?.onPause();
    hud?.onResume();
    hud?.onQuit();
    expect(dispatched).toEqual([
      { type: 'PYBOT_PAUSE' },
      { type: 'PYBOT_RESUME' },
      { type: 'PYBOT_DEACTIVATE' },
    ]);
  });

  it('passes the drawer opener through, and leaves it out when there is none', () => {
    const openPyBotTab = vi.fn();
    expect(buildAutopylotHud(runningState, vi.fn(), openPyBotTab)?.onOpenPyBotTab).toBe(
      openPyBotTab
    );
    expect(buildAutopylotHud(runningState, vi.fn())?.onOpenPyBotTab).toBeUndefined();
  });

  it('does nothing when there is no dispatch to send to', () => {
    const hud = buildAutopylotHud(runningState, undefined);
    expect(() => {
      hud?.onPause();
      hud?.onQuit();
    }).not.toThrow();
  });
});

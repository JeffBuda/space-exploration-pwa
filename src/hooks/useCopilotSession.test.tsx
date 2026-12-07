/**
 * useCopilotSession: ephemeral history that survives re-renders, resets on a new run
 * (seed change), dispatches confirmed actions, and performs the export side effects.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { copyTextSyncSafe } from '@/lib/logStorage';
import { downloadTextFile } from '@/lib/downloadFile';
import { useCopilotSession } from './useCopilotSession';

vi.mock('@/lib/logStorage', () => ({ copyTextSyncSafe: vi.fn() }));
vi.mock('@/lib/downloadFile', () => ({ downloadTextFile: vi.fn() }));

function setup(initial: GameState = buildCopilotState()) {
  const dispatch = vi.fn<GameDispatch>();
  const hook = renderHook(({ state }) => useCopilotSession(state, dispatch), {
    initialProps: { state: initial },
  });
  return { dispatch, ...hook };
}

describe('useCopilotSession', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts empty, then holds a pending proposal without dispatching', () => {
    const { result, dispatch } = setup();
    expect(result.current.messages).toEqual([]);
    expect(result.current.pendingMessageId).toBeNull();
    act(() => result.current.onSend('select kepler'));
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.pendingMessageId).toBe(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('dispatches the engine actions only after confirmation', () => {
    const { result, dispatch } = setup();
    act(() => result.current.onSend('select tesla'));
    act(() => result.current.onConfirm());
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'kepler-186' } },
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'tesla' } },
    ]);
    expect(result.current.pendingMessageId).toBeNull();
  });

  it('dispatches nothing when cancelled', () => {
    const { result, dispatch } = setup();
    act(() => result.current.onSend('select kepler'));
    act(() => result.current.onCancel());
    expect(dispatch).not.toHaveBeenCalled();
    expect(result.current.messages.at(-1)?.text).toBe('Cancelled.');
  });

  it('keeps the history across re-renders with the same seed', () => {
    const { result, rerender } = setup();
    act(() => result.current.onSend('status'));
    rerender({ state: buildCopilotState({ credits: 5 }) });
    expect(result.current.messages).toHaveLength(2);
  });

  it('clears the history and the pending proposal when the run seed changes', () => {
    const { result, rerender } = setup();
    act(() => result.current.onSend('status'));
    rerender({ state: { ...buildCopilotState(), originalSeed: 'a-new-run' } });
    expect(result.current.messages).toEqual([]);
    expect(result.current.pendingMessageId).toBeNull();
  });

  it('export copies the transcript synchronously on confirm', () => {
    const { result } = setup();
    act(() => result.current.onSend('export'));
    expect(copyTextSyncSafe).not.toHaveBeenCalled();
    act(() => result.current.onConfirm());
    expect(copyTextSyncSafe).toHaveBeenCalledTimes(1);
    const transcript = vi.mocked(copyTextSyncSafe).mock.calls[0][0];
    expect(transcript).toContain('Ship Co-Pilot session transcript');
    expect(transcript).toContain('Seed: copilot-test');
    expect(transcript).toContain('confirmation: confirmed');
    expect(downloadTextFile).not.toHaveBeenCalled();
  });

  it('export --file downloads copilot-log-<seed>.txt', () => {
    const { result } = setup();
    act(() => result.current.onSend('export --file'));
    act(() => result.current.onSend('yes'));
    expect(downloadTextFile).toHaveBeenCalledWith(
      'copilot-log-copilot-test.txt',
      expect.stringContaining('USER | STAR_SYSTEM_HUB @ sol')
    );
    expect(copyTextSyncSafe).not.toHaveBeenCalled();
  });
});

/**
 * useCopilotSession: ephemeral history that survives re-renders, resets on a new run
 * (seed change), dispatches confirmed actions, and performs the export side effects.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { copyTextToClipboard } from '@/lib/logStorage';
import { downloadTextFile } from '@/lib/downloadFile';
import { useCopilotSession } from './useCopilotSession';

vi.mock('@/lib/logStorage', () => ({ copyTextToClipboard: vi.fn() }));
vi.mock('@/lib/downloadFile', () => ({ downloadTextFile: vi.fn() }));

const copyMock = vi.mocked(copyTextToClipboard);

function setup(initial: GameState = buildCopilotState()) {
  const dispatch = vi.fn<GameDispatch>();
  const hook = renderHook(({ state }) => useCopilotSession(state, dispatch), {
    initialProps: { state: initial },
  });
  return { dispatch, ...hook };
}

/** One finished exchange, so the chat log has something to copy. */
function talked() {
  const result = setup();
  act(() => result.result.current.onSend('status'));
  act(() => result.result.current.onConfirm());
  return result;
}

describe('useCopilotSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    copyMock.mockResolvedValue(true);
  });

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

  it('copying the chat log writes the clipboard on send and reports success only after it resolves', async () => {
    let resolveCopy: (copied: boolean) => void = () => {};
    copyMock.mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveCopy = resolve;
      })
    );
    const { result } = talked();
    act(() => result.current.onSend('Copy the chat log.'));
    expect(copyMock).toHaveBeenCalledTimes(1);
    const transcript = copyMock.mock.calls[0]?.[0] ?? '';
    expect(transcript).toContain('Ship Co-Pilot session transcript');
    expect(transcript).toContain('Seed: copilot-test');
    expect(transcript).toContain('USER\n  status');
    expect(transcript).toContain('USER\n  Copy the chat log.');
    expect(transcript).not.toContain('parsed:');
    expect(transcript).not.toContain('confirmation:');
    // No success claim while the write is still pending.
    expect(result.current.messages.at(-1)?.text).toBe(
      'Copying this conversation to the clipboard…'
    );
    await act(async () => {
      resolveCopy(true);
      await Promise.resolve();
    });
    expect(result.current.messages.at(-1)?.text).toBe('Conversation copied to the clipboard.');
    expect(result.current.copyFallbackText).toBeNull();
    expect(downloadTextFile).not.toHaveBeenCalled();
  });

  it('a failed clipboard write reports failure and exposes the transcript as selectable fallback text', async () => {
    copyMock.mockResolvedValue(false);
    const { result } = talked();
    act(() => result.current.onSend('Copy our conversation.'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.messages.at(-1)?.text).toContain("couldn't copy the conversation");
    expect(result.current.copyFallbackText).toContain('Ship Co-Pilot session transcript');
    expect(result.current.copyFallbackText).toContain('USER\n  Copy our conversation.');
    act(() => result.current.onDismissCopyFallback());
    expect(result.current.copyFallbackText).toBeNull();
  });

  it('the Copy chat log button copies without a typed request, and does nothing when empty', async () => {
    const empty = setup();
    act(() => empty.result.current.onCopyChatLog());
    expect(copyMock).not.toHaveBeenCalled();

    const { result } = talked();
    act(() => result.current.onCopyChatLog());
    expect(copyMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.messages.at(-1)?.text).toBe('Conversation copied to the clipboard.');
  });

  it('copying an empty conversation in chat copies nothing', () => {
    const { result } = setup();
    act(() => result.current.onSend('Copy this chat.'));
    expect(copyMock).not.toHaveBeenCalled();
    expect(result.current.messages.at(-1)?.text).toContain('nothing to copy yet');
  });

  it('export --file downloads copilot-log-<seed>.txt', () => {
    const { result } = setup();
    act(() => result.current.onSend('export --file'));
    act(() => result.current.onSend('yes'));
    expect(downloadTextFile).toHaveBeenCalledWith(
      'copilot-log-copilot-test.txt',
      expect.stringContaining('USER\n  export --file')
    );
    expect(copyMock).not.toHaveBeenCalled();
  });
});

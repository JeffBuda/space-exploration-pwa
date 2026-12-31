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

const prefs = vi.hoisted(() => ({
  readConfirmations: vi.fn<() => Promise<boolean>>(),
  saveConfirmations: vi.fn<(enabled: boolean) => Promise<void>>(),
}));
vi.mock('@/lib/copilotPrefsStore', () => ({ createCopilotPrefsStore: () => prefs }));

/** A plotted route: "clear route" is a change that still asks "Proceed?" (select no longer does). */
const ROUTED = buildCopilotState({ activeRoute: ['kepler-186'] });

const copyMock = vi.mocked(copyTextToClipboard);

function setup(
  initial: GameState = buildCopilotState(),
  options: Parameters<typeof useCopilotSession>[2] = {}
) {
  const dispatch = vi.fn<GameDispatch>();
  const hook = renderHook(({ state }) => useCopilotSession(state, dispatch, options), {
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
    prefs.readConfirmations.mockResolvedValue(true);
    prefs.saveConfirmations.mockResolvedValue(undefined);
  });

  it('starts with a time-aware greeting, then holds a pending proposal without dispatching', () => {
    const { result, dispatch } = setup(ROUTED);
    expect(result.current.pendingMessageId).toBeNull();
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]).toMatchObject({ role: 'copilot' });
    expect(result.current.messages[0]?.text).toMatch(
      /^Good (?:morning|afternoon|evening|night)\. StarBot online\./
    );
    act(() => result.current.onSend('clear route'));
    expect(result.current.messages).toHaveLength(3);
    expect(result.current.pendingMessageId).toBe(2);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('hands each reply a typed command produced to the shell, inside the tap', () => {
    const onReplies = vi.fn<(replies: readonly string[]) => void>();
    const { result } = setup(ROUTED, { onReplies });
    expect(onReplies).not.toHaveBeenCalled();
    act(() => result.current.onSend('clear route'));
    expect(onReplies).toHaveBeenCalledTimes(1);
    const replies: readonly string[] = onReplies.mock.calls[0][0];
    expect(replies).toHaveLength(1);
    expect(replies[0]).toBe(result.current.messages.at(-1)?.text);
    expect(replies[0]).toMatch(/Proceed\?/);
  });

  it('hands the shell the top rows of a card with its text, so a status can be read aloud', () => {
    const onReplies = vi.fn<(replies: readonly string[]) => void>();
    const { result } = setup(undefined, { onReplies });
    act(() => result.current.onSend('status'));
    const [spoken] = onReplies.mock.calls[0][0];
    expect(spoken.split('\n').slice(0, 5)).toEqual([
      'Ship status:',
      'Screen: Star System Hub',
      'Location: Sol',
      'Credits: 1,000 CR',
      'Energy: 100 / 100 EN',
    ]);
    expect(spoken).not.toContain('Codex');
  });

  it('hands over the reply to a confirmation and to a cancellation', () => {
    const onReplies = vi.fn<(replies: readonly string[]) => void>();
    const { result } = setup(ROUTED, { onReplies });
    act(() => result.current.onSend('clear route'));
    onReplies.mockClear();
    act(() => result.current.onConfirm());
    expect(onReplies).toHaveBeenCalledTimes(1);
    expect(onReplies.mock.calls[0][0]).toEqual([result.current.messages.at(-1)?.text]);
    act(() => result.current.onSend('clear route'));
    onReplies.mockClear();
    act(() => result.current.onCancel());
    expect(onReplies).toHaveBeenCalledTimes(1);
  });

  it('dispatches the engine actions only after confirmation', () => {
    const { result, dispatch } = setup(ROUTED);
    act(() => result.current.onSend('clear route'));
    act(() => result.current.onConfirm());
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([{ type: 'CLEAR_ROUTE' }]);
    expect(result.current.pendingMessageId).toBeNull();
  });

  it('dispatches a harmless order at once, with nothing to confirm', () => {
    const { result, dispatch } = setup();
    act(() => result.current.onSend('select tesla'));
    expect(result.current.pendingMessageId).toBeNull();
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'kepler-186' } },
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'tesla' } },
    ]);
  });

  it('dispatches nothing when cancelled', () => {
    const { result, dispatch } = setup(ROUTED);
    act(() => result.current.onSend('clear route'));
    act(() => result.current.onCancel());
    expect(dispatch).not.toHaveBeenCalled();
    expect(result.current.messages.at(-1)?.text).toBe('Cancelled.');
  });

  it('keeps the history across re-renders with the same seed', () => {
    const { result, rerender } = setup();
    act(() => result.current.onSend('status'));
    rerender({ state: buildCopilotState({ credits: 5 }) });
    expect(result.current.messages).toHaveLength(3);
  });

  it('owns the half-typed draft above the drawer, and clears it with a new run', () => {
    const { result, rerender } = setup();
    expect(result.current.draft).toBe('');
    act(() => result.current.onDraftChange('select kep'));
    rerender({ state: buildCopilotState({ credits: 5 }) });
    expect(result.current.draft).toBe('select kep');
    rerender({ state: { ...buildCopilotState(), originalSeed: 'a-new-run' } });
    expect(result.current.draft).toBe('');
  });

  it('clears the history and the pending proposal when the run seed changes', () => {
    const { result, rerender } = setup();
    act(() => result.current.onSend('status'));
    rerender({ state: { ...buildCopilotState(), originalSeed: 'a-new-run' } });
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]?.text).toMatch(
      /^Good (?:morning|afternoon|evening|night)\. StarBot online\./
    );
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

  it('the Copy chat log button copies without a typed request, greeting included', async () => {
    const fresh = setup();
    act(() => fresh.result.current.onCopyChatLog());
    expect(copyMock).toHaveBeenCalledTimes(1);
    expect(copyMock.mock.calls[0]?.[0]).toContain('StarBot online. Type a command');

    const { result } = talked();
    act(() => result.current.onCopyChatLog());
    expect(copyMock).toHaveBeenCalledTimes(2);
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.messages.at(-1)?.text).toBe('Conversation copied to the clipboard.');
  });

  it('a rapid double copy posts only one clipboard confirmation', async () => {
    const { result } = talked();
    const before = copyMock.mock.calls.length;
    act(() => result.current.onCopyChatLog());
    act(() => result.current.onCopyChatLog());
    expect(copyMock.mock.calls.length).toBe(before + 1);
    await act(async () => {
      await Promise.resolve();
    });
    const successes = result.current.messages.filter(
      (m) => m.text === 'Conversation copied to the clipboard.'
    );
    expect(successes).toHaveLength(1);
  });

  it('copying in chat copies the opening greeting before anything else is said', async () => {
    const { result } = setup();
    act(() => result.current.onSend('Copy this chat.'));
    expect(copyMock).toHaveBeenCalledTimes(1);
    expect(copyMock.mock.calls[0]?.[0]).toContain('StarBot online. Type a command');
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.messages.at(-1)?.text).toBe('Conversation copied to the clipboard.');
  });

  it('export --file downloads copilot-log-<seed>.txt', () => {
    const { result } = setup();
    act(() => result.current.onSend('export --file'));
    expect(result.current.pendingMessageId).toBeNull();
    expect(downloadTextFile).toHaveBeenCalledWith(
      'copilot-log-copilot-test.txt',
      expect.stringContaining('USER\n  export --file')
    );
    expect(copyMock).not.toHaveBeenCalled();
  });

  describe('the confirmation switch', () => {
    it('is read from the chat settings on mount', async () => {
      prefs.readConfirmations.mockResolvedValue(false);
      const { result } = setup(ROUTED);
      await act(async () => {
        await Promise.resolve();
      });
      act(() => result.current.onSend('clear route'));
      expect(result.current.pendingMessageId).toBeNull();
    });

    it('is saved when the player turns it off, and again when on', async () => {
      const { result } = setup(ROUTED);
      act(() => result.current.onSend('disable confirmation'));
      expect(prefs.saveConfirmations).toHaveBeenLastCalledWith(false);
      act(() => result.current.onSend('enable confirmation'));
      expect(prefs.saveConfirmations).toHaveBeenLastCalledWith(true);
      await act(async () => {
        await Promise.resolve();
      });
    });

    it('is not saved when a line leaves it as it was', () => {
      const { result } = setup(ROUTED);
      act(() => result.current.onSend('status'));
      expect(prefs.saveConfirmations).not.toHaveBeenCalled();
    });

    it('survives a new run, which clears the history', () => {
      const { result, rerender } = setup(ROUTED);
      act(() => result.current.onSend('disable confirmation'));
      rerender({ state: { ...ROUTED, originalSeed: 'a-new-run' } });
      expect(result.current.messages).toHaveLength(1);
      expect(result.current.messages[0]?.text).toMatch(
        /^Good (?:morning|afternoon|evening|night)\. StarBot online\./
      );
      act(() => result.current.onSend('clear route'));
      expect(result.current.pendingMessageId).toBeNull();
    });
  });
});

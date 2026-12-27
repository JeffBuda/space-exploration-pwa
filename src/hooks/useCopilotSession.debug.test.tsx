/**
 * The debug shell is its own chunk: typing a debug line fetches it, and a line sent before it has
 * arrived waits for it. Kept in its own file so the shell starts out unloaded.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { copyTextToClipboard } from '@/lib/logStorage';
import { DEBUG_SHELL } from '@/lib/debugShell';
import { loadDebugShell } from '@/lib/debugShellLoader';
import { plugInDebugShell } from '@/lib/debugShellSlot';
import { useCopilotSession } from './useCopilotSession';

vi.mock('@/lib/logStorage', () => ({
  copyTextToClipboard: vi.fn(),
  logStorage: { getLogSnapshotSync: () => ({ entries: [], errors: [], initialSnapshot: null }) },
}));
vi.mock('@/lib/downloadFile', () => ({ downloadTextFile: vi.fn() }));
vi.mock('@/lib/debugShellLoader', () => ({ loadDebugShell: vi.fn() }));

const prefs = vi.hoisted(() => ({
  readConfirmations: vi.fn<() => Promise<boolean>>(),
  saveConfirmations: vi.fn<(enabled: boolean) => Promise<void>>(),
}));
vi.mock('@/lib/copilotPrefsStore', () => ({ createCopilotPrefsStore: () => prefs }));

const copyMock = vi.mocked(copyTextToClipboard);
const loadMock = vi.mocked(loadDebugShell);

function setup() {
  return renderHook(() => useCopilotSession(buildCopilotState(), vi.fn<GameDispatch>()));
}

const settle = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

describe('useCopilotSession with the debug shell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    copyMock.mockResolvedValue(true);
    prefs.readConfirmations.mockResolvedValue(true);
    prefs.saveConfirmations.mockResolvedValue(undefined);
  });

  it('starts fetching the shell as soon as the draft opens with debug', () => {
    loadMock.mockResolvedValue(true);
    const { result } = setup();
    act(() => result.current.onDraftChange('status'));
    expect(loadMock).not.toHaveBeenCalled();
    act(() => result.current.onDraftChange('dbg ls'));
    expect(loadMock).toHaveBeenCalledTimes(1);
    expect(result.current.draft).toBe('dbg ls');
  });

  it('says so when the shell cannot be fetched', async () => {
    loadMock.mockResolvedValue(false);
    const { result } = setup();
    act(() => result.current.onSend('debug ls systems'));
    await settle();
    expect(result.current.messages.at(-1)?.text).toContain("couldn't load the debug tools");
  });

  it('holds a line sent before the shell arrived, then runs it', async () => {
    loadMock.mockImplementation(() => {
      plugInDebugShell(DEBUG_SHELL);
      return Promise.resolve(true);
    });
    const { result } = setup();
    act(() => result.current.onSend('debug ls systems'));
    await settle();
    expect(result.current.messages.at(-1)?.text).toContain('4 systems:');
  });

  it('a debug copy stage writes the whole result to the clipboard and reports it', async () => {
    const { result } = setup();
    act(() => result.current.onSend('debug ls systems then copy'));
    expect(loadMock).not.toHaveBeenCalled();
    expect(copyMock).toHaveBeenCalledTimes(1);
    expect(copyMock.mock.calls[0]?.[0]).toMatch(
      /^# debug ls systems then copy · seed copilot-test/
    );
    await settle();
    expect(result.current.messages.at(-1)?.text).toBe('Copied to the clipboard.');
    expect(result.current.copyFallbackText).toBeNull();
  });

  it('a failed debug copy shows the text so it can be selected by hand', async () => {
    copyMock.mockResolvedValue(false);
    const { result } = setup();
    act(() => result.current.onSend('debug ls systems then copy'));
    await settle();
    expect(result.current.messages.at(-1)?.text).toContain("couldn't copy that");
    expect(result.current.copyFallbackText).toContain('# debug ls systems then copy');
  });
});

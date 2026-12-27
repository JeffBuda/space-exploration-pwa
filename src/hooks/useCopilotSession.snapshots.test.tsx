/**
 * Snapshot lines through the real chat hook: the shell asks, the hook runs the effect against the
 * snapshot store and, for a restore, hands the saved run to the app's importer.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { plugInDebugHost } from '@/lib/debugHostSlot';
import type { SnapshotInfo } from '@/lib/debugShell/hostTypes';
import { DEBUG_SHELL } from '@/lib/debugShell';
import { plugInDebugShell } from '@/lib/debugShellSlot';
import type { SnapshotStore } from '@/lib/snapshotStore';
import { useCopilotSession } from './useCopilotSession';

vi.mock('@/lib/copilotPrefsStore', () => ({
  createCopilotPrefsStore: () => ({
    readConfirmations: () => Promise.resolve(true),
    saveConfirmations: () => Promise.resolve(),
  }),
}));

const INFO: SnapshotInfo = {
  name: 'before',
  savedAtMs: 1_700_000_000_000,
  seed: 'abc',
  elapsedSeconds: 10,
  credits: 3,
  bytes: 2048,
};

const store = vi.hoisted(() => ({
  infos: vi.fn<SnapshotStore['infos']>(),
  refresh: vi.fn<SnapshotStore['refresh']>(),
  save: vi.fn<SnapshotStore['save']>(),
  read: vi.fn<SnapshotStore['read']>(),
  remove: vi.fn<SnapshotStore['remove']>(),
}));
vi.mock('@/lib/snapshotStore', () => ({ createSnapshotStore: () => store }));

const settle = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

function setup(importSave: (json: string) => boolean) {
  const state = buildCopilotState();
  const hook = renderHook(() =>
    useCopilotSession(state, vi.fn<GameDispatch>(), { onImportSave: importSave })
  );
  return { ...hook, state };
}

const lastText = (messages: readonly { readonly text: string }[]): string | undefined =>
  messages.at(-1)?.text;

describe('useCopilotSession snapshots', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    plugInDebugShell(DEBUG_SHELL);
    store.infos.mockReturnValue([INFO]);
    store.refresh.mockResolvedValue([INFO]);
    store.save.mockResolvedValue(true);
    store.read.mockResolvedValue('{"saved":"run"}');
    store.remove.mockResolvedValue(undefined);
  });

  afterEach(() => {
    plugInDebugHost(null);
  });

  it('warms the slots when the draft opens with debug, once', async () => {
    const { result } = setup(() => true);
    act(() => result.current.onDraftChange('status'));
    expect(store.refresh).not.toHaveBeenCalled();
    act(() => result.current.onDraftChange('debug snap'));
    await settle();
    act(() => result.current.onDraftChange('debug snapshot'));
    expect(store.refresh).toHaveBeenCalledTimes(1);
  });

  it('lists the slots the store holds', () => {
    const { result } = setup(() => true);
    act(() => result.current.onSend('debug snapshot'));
    expect(lastText(result.current.messages)).toContain('before · saved 2023-11-14T22:13:20Z');
  });

  it('saves the live game into the store, with the time of the save', async () => {
    const { result, state } = setup(() => true);
    act(() => result.current.onSend('debug snapshot save fresh'));
    await settle();
    expect(store.save).toHaveBeenCalledTimes(1);
    expect(store.save.mock.calls[0]?.slice(0, 2)).toEqual(['fresh', state]);
  });

  it('says so when the browser keeps no storage for the slot', async () => {
    store.save.mockResolvedValue(false);
    const { result } = setup(() => true);
    act(() => result.current.onSend('debug snapshot save fresh'));
    await settle();
    expect(lastText(result.current.messages)).toContain('need browser storage');
  });

  it('says so when writing the slot fails', async () => {
    store.save.mockRejectedValue(new Error('quota'));
    const { result } = setup(() => true);
    act(() => result.current.onSend('debug snapshot save fresh'));
    await settle();
    expect(lastText(result.current.messages)).toContain('need browser storage');
  });

  it('restores only after the player confirms, by handing the saved run to the importer', async () => {
    const importSave = vi.fn<(json: string) => boolean>().mockReturnValue(true);
    const { result } = setup(importSave);
    act(() => result.current.onSend('debug snapshot load before'));
    expect(importSave).not.toHaveBeenCalled();
    act(() => result.current.onConfirm());
    await settle();
    expect(store.read).toHaveBeenCalledWith('before', expect.any(Number));
    expect(importSave).toHaveBeenCalledWith('{"saved":"run"}');
  });

  it('leaves the game alone and says so when the saved run is not valid', async () => {
    const importSave = vi.fn<(json: string) => boolean>().mockReturnValue(false);
    const { result } = setup(importSave);
    act(() => result.current.onSend('debug snapshot load before'));
    act(() => result.current.onConfirm());
    await settle();
    expect(lastText(result.current.messages)).toContain('could not restore snapshot “before”');
  });

  it('leaves the game alone when the slot cannot be read', async () => {
    store.read.mockRejectedValue(new Error('gone'));
    const importSave = vi.fn<(json: string) => boolean>();
    const { result } = setup(importSave);
    act(() => result.current.onSend('debug snapshot load before'));
    act(() => result.current.onConfirm());
    await settle();
    expect(importSave).not.toHaveBeenCalled();
    expect(lastText(result.current.messages)).toContain('could not read snapshot “before”');
  });

  it('deletes a slot after the player confirms', async () => {
    const { result } = setup(() => true);
    act(() => result.current.onSend('debug snapshot rm before'));
    expect(store.remove).not.toHaveBeenCalled();
    act(() => result.current.onConfirm());
    await settle();
    expect(store.remove).toHaveBeenCalledWith('before');
  });

  it('shows what the last chat command changed', () => {
    const dispatch = vi.fn<GameDispatch>();
    const state = buildCopilotState();
    const { result } = renderHook(() => useCopilotSession(state, dispatch));
    act(() => result.current.onSend('debug set credits 5'));
    act(() => result.current.onSend('debug diff'));
    expect(lastText(result.current.messages)).toContain('credits · before=1000 after=5');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { VoiceOutputControl } from '@/lib/voiceOutputControl';
import { buildCopilotState } from '@/test/copilotFixture';
import { useStarbotChat } from './useStarbotChat';

const voice = vi.hoisted(() => ({
  control: { supported: true, enabled: true } as unknown as VoiceOutputControl,
  speakReplies: vi.fn<(replies: readonly string[]) => void>(),
}));

vi.mock('./useVoiceOutput', () => ({ useVoiceOutput: () => voice }));
vi.mock('@/lib/copilotPrefsStore', () => ({
  createCopilotPrefsStore: () => ({
    readConfirmations: () => Promise.resolve(true),
    saveConfirmations: () => Promise.resolve(),
  }),
}));

describe('useStarbotChat', () => {
  it('is the Co-Pilot chat with the voice-reply controls alongside', () => {
    const { result } = renderHook(() => useStarbotChat(buildCopilotState(), vi.fn<GameDispatch>()));
    expect(result.current.voiceOutput).toBe(voice.control);
    expect(result.current.messages).toHaveLength(1);
  });

  it('reads the reply to a command aloud through the voice controls', () => {
    const { result } = renderHook(() => useStarbotChat(buildCopilotState(), vi.fn<GameDispatch>()));
    act(() => result.current.onSend('where'));
    expect(voice.speakReplies).toHaveBeenCalledTimes(1);
    expect(voice.speakReplies).toHaveBeenCalledWith([result.current.messages.at(-1)?.text]);
  });

  it('reads the top rows of a status card aloud, not just its heading', () => {
    voice.speakReplies.mockClear();
    const { result } = renderHook(() => useStarbotChat(buildCopilotState(), vi.fn<GameDispatch>()));
    act(() => result.current.onSend('status'));
    expect(voice.speakReplies).toHaveBeenCalledWith([
      'Ship status:\nScreen: Star System Hub\nLocation: Sol\nCredits: 1,000 CR\nEnergy: 100 / 100 EN',
    ]);
  });

  it('passes the shell hooks on to the session', () => {
    const onOpenPyBotTab = vi.fn();
    const { result } = renderHook(() =>
      useStarbotChat(buildCopilotState(), vi.fn<GameDispatch>(), { onOpenPyBotTab })
    );
    act(() => result.current.onSend('autopylot edit'));
    expect(onOpenPyBotTab).toHaveBeenCalledTimes(1);
  });
});

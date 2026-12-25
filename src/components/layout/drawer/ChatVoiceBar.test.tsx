// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDebugLog, getDebugLog } from '@/lib/debugLog';
import type { SpeechRecognitionControl } from '@/hooks/useSpeechRecognition';
import { VoiceBar } from './ChatVoiceBar';

const speech: SpeechRecognitionControl = {
  isSupported: true,
  isListening: false,
  speechState: 'idle',
  isStarting: false,
  isStopping: false,
  interimTranscript: '',
  error: null,
  errorCode: null,
  startListening: vi.fn(),
  stopListening: vi.fn(),
  toggleListening: vi.fn(),
  clearError: vi.fn(),
};

beforeEach(() => {
  clearDebugLog();
  vi.clearAllMocks();
});

describe('VoiceBar mic tap diagnostics', () => {
  it('logs pointerdown and click with the hook state, then toggles once', async () => {
    render(
      <VoiceBar
        speech={speech}
        statusNode={null}
        keyboardOpen={false}
        copyDisabled={false}
        onCopyChatLog={vi.fn()}
        onOpenKeyboard={vi.fn()}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Tap to speak to StarBot' }));
    const log = getDebugLog()
      .filter((entry) => entry.label === 'voice-api')
      .map((entry) => entry.text)
      .join('\n');
    expect(log).toContain('ui mic-tap pointerdown isSupported=true');
    expect(log).toContain('ui mic-tap click isSupported=true isListening=false phase=idle');
    expect(log).toContain('action=toggleListening');
    expect(speech.toggleListening).toHaveBeenCalledTimes(1);
  });
});

describe('VoiceBar on the desktop deck', () => {
  const bar = (listening: boolean) => (
    <VoiceBar
      speech={{ ...speech, isListening: listening }}
      statusNode={null}
      keyboardOpen={false}
      copyDisabled={false}
      onCopyChatLog={vi.fn()}
      onOpenKeyboard={vi.fn()}
    />
  );

  it('is quiet while idle so the map keeps the one primary call to action', () => {
    render(bar(false));
    expect(screen.getByRole('button', { name: 'Tap to speak to StarBot' }).className).toContain(
      'xl:bg-secondary'
    );
  });

  it('turns primary only while listening', () => {
    render(bar(true));
    expect(screen.getByRole('button', { name: 'Stop listening' }).className).not.toContain(
      'xl:bg-secondary'
    );
  });
});

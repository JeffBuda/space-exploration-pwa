import { describe, expect, it, vi } from 'vitest';
import type { OnDeviceStage, OnDeviceVoiceStatus } from '@/hooks/onDeviceVoiceTypes';
import type { SpeechRecognitionControl } from '@/hooks/useSpeechRecognition';
import { micButtonLabel, voiceStatusText } from './chatVoiceStatus';

function control(patch: Partial<SpeechRecognitionControl> = {}): SpeechRecognitionControl {
  return {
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
    ...patch,
  };
}

function onDevice(stage: OnDeviceStage, patch: Partial<OnDeviceVoiceStatus> = {}) {
  return {
    stage,
    progress: null,
    notice: null,
    downloadMegabytes: 50,
    confirmDownload: vi.fn(),
    declineDownload: vi.fn(),
    ...patch,
  };
}

describe('voiceStatusText', () => {
  it('says nothing while idle', () => {
    expect(voiceStatusText(control())).toBeNull();
  });

  it('shows the phase of a Web Speech session', () => {
    expect(voiceStatusText(control({ isListening: true }))).toBe('Listening…');
    expect(voiceStatusText(control({ isListening: true, isStarting: true }))).toBe('Starting…');
    expect(voiceStatusText(control({ isStopping: true }))).toBe('Stopping…');
  });

  it('shows the interim transcript, and an error above everything else', () => {
    expect(voiceStatusText(control({ isListening: true, interimTranscript: 'buy iron' }))).toBe(
      'Listening… “buy iron”'
    );
    expect(
      voiceStatusText(control({ isListening: true, interimTranscript: 'x', error: 'No mic.' }))
    ).toBe('No mic.');
  });

  it('asks for the download in words, with its size', () => {
    expect(voiceStatusText(control({ onDevice: onDevice('consent') }))).toBe(
      'Voice runs on your device and needs a one-time 50 MB download.'
    );
  });

  it('shows download progress as a whole percentage', () => {
    expect(
      voiceStatusText(control({ onDevice: onDevice('downloading', { progress: 0.376 }) }))
    ).toBe('Downloading the voice model… 38%');
    expect(voiceStatusText(control({ onDevice: onDevice('downloading') }))).toBe(
      'Downloading the voice model… 0%'
    );
  });

  it('shows recognizing, the ready note, and falls through for recording stages', () => {
    expect(voiceStatusText(control({ onDevice: onDevice('transcribing') }))).toBe('Transcribing…');
    expect(
      voiceStatusText(control({ onDevice: onDevice('idle', { notice: 'Voice is ready.' }) }))
    ).toBe('Voice is ready.');
    expect(voiceStatusText(control({ onDevice: onDevice('idle') }))).toBeNull();
    expect(voiceStatusText(control({ onDevice: onDevice('listening'), isListening: true }))).toBe(
      'Listening…'
    );
    expect(
      voiceStatusText(
        control({ onDevice: onDevice('starting'), isListening: true, isStarting: true })
      )
    ).toBe('Starting…');
  });
});

describe('micButtonLabel', () => {
  it('names the action the tap performs', () => {
    expect(micButtonLabel(control())).toBe('Tap to Speak');
    expect(micButtonLabel(control({ isListening: true }))).toBe('Listening… Tap to Stop');
    expect(micButtonLabel(control({ isListening: true, isStarting: true }))).toBe(
      'Starting… Tap to Stop'
    );
    expect(micButtonLabel(control({ isStopping: true }))).toBe('Stopping… Tap to Force Stop');
  });

  it('names the on-device waits', () => {
    expect(micButtonLabel(control({ onDevice: onDevice('downloading') }))).toBe(
      'Downloading voice…'
    );
    expect(micButtonLabel(control({ onDevice: onDevice('transcribing'), isStopping: true }))).toBe(
      'Transcribing… Tap to Cancel'
    );
  });
});

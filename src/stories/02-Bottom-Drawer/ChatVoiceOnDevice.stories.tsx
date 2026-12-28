import type { Meta, StoryObj } from '@storybook/react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { VoiceBar } from '@/components/layout/drawer/ChatVoiceBar';
import { voiceStatusText } from '@/components/layout/drawer/chatVoiceStatus';
import type { OnDeviceStage, OnDeviceVoiceStatus } from '@/hooks/onDeviceVoiceTypes';
import type { SpeechRecognitionControl } from '@/hooks/useSpeechRecognition';

const meta: Meta<typeof VoiceBar> = {
  title: '02-Bottom-Drawer/ChatVoice on this device',
  component: VoiceBar,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone15' } },
};

export default meta;
type Story = StoryObj<typeof VoiceBar>;

function onDevice(
  stage: OnDeviceStage,
  patch: Partial<OnDeviceVoiceStatus> = {}
): OnDeviceVoiceStatus {
  return {
    stage,
    progress: null,
    notice: null,
    downloadMegabytes: 50,
    confirmDownload: fn(),
    declineDownload: fn(),
    ...patch,
  };
}

function speechIn(status: OnDeviceVoiceStatus): SpeechRecognitionControl {
  const listening = status.stage === 'listening' || status.stage === 'starting';
  return {
    isSupported: true,
    isListening: listening,
    speechState: listening ? 'listening' : status.stage === 'transcribing' ? 'stopping' : 'idle',
    isStarting: status.stage === 'starting',
    isStopping: status.stage === 'transcribing',
    interimTranscript: '',
    error: null,
    errorCode: null,
    startListening: fn(),
    stopListening: fn(),
    toggleListening: fn(),
    clearError: fn(),
    onDevice: status,
  };
}

function Bar({ status }: { status: OnDeviceVoiceStatus }) {
  const speech = speechIn(status);
  const text = voiceStatusText(speech);
  return (
    <div className="mx-auto w-full max-w-[390px] bg-background">
      <VoiceBar
        speech={speech}
        statusNode={text === null ? null : <p className="pb-2 text-sm">{text}</p>}
        keyboardOpen={false}
        copyDisabled
        onCopyChatLog={fn()}
        onOpenKeyboard={fn()}
      />
    </div>
  );
}

/** First tap on a phone that has not downloaded the model: nothing is fetched until the player agrees. */
export const AsksBeforeDownloading: Story = {
  render: () => <Bar status={onDevice('consent')} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: /download the 50 megabyte/i })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Not now, type instead' }));
  },
};

export const Downloading: Story = {
  render: () => <Bar status={onDevice('downloading', { progress: 0.4 })} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('progressbar', { name: 'Voice model download' })).toBeVisible();
    await expect(canvas.getByText('Downloading the voice model… 40%')).toBeVisible();
  },
};

export const ReadyToSpeak: Story = {
  render: () => (
    <Bar status={onDevice('idle', { notice: 'Voice is ready. Tap the microphone and speak.' })} />
  ),
};

export const Recording: Story = {
  render: () => <Bar status={onDevice('listening')} />,
};

export const Recognizing: Story = {
  render: () => <Bar status={onDevice('transcribing')} />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Transcribing…')).toBeVisible();
  },
};

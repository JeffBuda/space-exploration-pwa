import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { VoiceOutputControl } from '@/lib/voiceOutputControl';
import { StarbotOptionsTab } from './StarbotOptionsTab';

const SAMANTHA = { voiceURI: 'uri:samantha', name: 'Samantha', lang: 'en-US', localService: true };
const DANIEL = { voiceURI: 'uri:daniel', name: 'Daniel', lang: 'en-GB', localService: false };

function control(overrides: Partial<VoiceOutputControl> = {}): VoiceOutputControl {
  return {
    supported: true,
    enabled: false,
    speaking: false,
    prefs: { enabled: false, voiceUri: null, rate: 1, pitch: 1 },
    voices: [SAMANTHA, DANIEL],
    automaticVoice: SAMANTHA,
    onEnabledChange: vi.fn(),
    onStop: vi.fn(),
    onListenStart: vi.fn(),
    onVoiceChange: vi.fn(),
    onRateChange: vi.fn(),
    onPitchChange: vi.fn(),
    onTest: vi.fn(),
    ...overrides,
  };
}

describe('StarbotOptionsTab', () => {
  it('groups the voice-reply switch above the voice, rate and pitch choices', () => {
    render(<StarbotOptionsTab voice={control()} />);
    expect(screen.getByRole('region', { name: 'Voice replies' })).toBeInTheDocument();
    const sound = screen.getByRole('region', { name: 'Voice' });
    expect(within(sound).getByRole('combobox', { name: 'StarBot voice' })).toBeInTheDocument();
    expect(within(sound).getByRole('slider', { name: 'Rate' })).toBeInTheDocument();
    expect(within(sound).getByRole('slider', { name: 'Pitch' })).toBeInTheDocument();
    expect(within(sound).getByRole('button', { name: 'Test voice' })).toBeInTheDocument();
  });

  it('turns voice replies on and off with the switch', async () => {
    const voice = control();
    render(<StarbotOptionsTab voice={voice} />);
    const toggle = screen.getByRole('switch', { name: 'Speak StarBot replies' });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    expect(voice.onEnabledChange).toHaveBeenCalledWith(true);
  });

  it('reflects a switch that is already on', () => {
    render(<StarbotOptionsTab voice={control({ enabled: true })} />);
    expect(screen.getByRole('switch', { name: 'Speak StarBot replies' })).toBeChecked();
  });

  it('offers Automatic, named for the voice it stands for, then every voice', () => {
    render(<StarbotOptionsTab voice={control()} />);
    const select = screen.getByRole('combobox', { name: 'StarBot voice' });
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Automatic (Samantha)', 'Samantha (en-US)', 'Daniel (en-GB, online)']);
    expect(select).toHaveValue('');
  });

  it('names Automatic as the device default when the device lists no voice yet', () => {
    render(<StarbotOptionsTab voice={control({ voices: [], automaticVoice: null })} />);
    expect(screen.getByRole('option', { name: 'Automatic (device default)' })).toBeInTheDocument();
  });

  it('picks a voice, and goes back to Automatic', async () => {
    const voice = control({
      prefs: { enabled: false, voiceUri: 'uri:daniel', rate: 1, pitch: 1 },
    });
    render(<StarbotOptionsTab voice={voice} />);
    const select = screen.getByRole('combobox', { name: 'StarBot voice' });
    expect(select).toHaveValue('uri:daniel');
    await userEvent.selectOptions(select, 'uri:samantha');
    expect(voice.onVoiceChange).toHaveBeenLastCalledWith('uri:samantha');
    await userEvent.selectOptions(select, '');
    expect(voice.onVoiceChange).toHaveBeenLastCalledWith(null);
  });

  it('shows Automatic when the chosen voice is no longer installed', () => {
    const voice = control({ prefs: { enabled: false, voiceUri: 'uri:gone', rate: 1, pitch: 1 } });
    render(<StarbotOptionsTab voice={voice} />);
    expect(screen.getByRole('combobox', { name: 'StarBot voice' })).toHaveValue('');
  });

  it('shows the rate and pitch and steps them with the buttons', async () => {
    const voice = control({ prefs: { enabled: false, voiceUri: null, rate: 1.2, pitch: 0.9 } });
    render(<StarbotOptionsTab voice={voice} />);
    expect(screen.getByRole('slider', { name: 'Rate' })).toHaveValue('1.2');
    expect(screen.getByRole('slider', { name: 'Pitch' })).toHaveValue('0.9');
    await userEvent.click(screen.getByRole('button', { name: 'Increase Rate' }));
    expect(voice.onRateChange).toHaveBeenCalledWith(1.25);
    await userEvent.click(screen.getByRole('button', { name: 'Decrease Pitch' }));
    expect(voice.onPitchChange).toHaveBeenCalledWith(0.85);
  });

  it('plays a sample on Test voice', async () => {
    const voice = control();
    render(<StarbotOptionsTab voice={voice} />);
    await userEvent.click(screen.getByRole('button', { name: 'Test voice' }));
    expect(voice.onTest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a browser that cannot speak', control({ supported: false })],
    ['a shell that offers no speech', undefined],
  ])('explains that replies stay text in %s', (_label, voice) => {
    render(<StarbotOptionsTab voice={voice} />);
    expect(screen.getByText(/cannot speak aloud/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});

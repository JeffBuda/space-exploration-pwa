import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { noop } from '@/lib/noop';
import { jammerConfigFor } from '../config';
import { SignalJammerScreen, type SignalJammerScreenProps } from './SignalJammerScreen';
import { SIGNAL_JAMMER_UI } from './signalJammerUi';

const props = (overrides: Partial<SignalJammerScreenProps> = {}): SignalJammerScreenProps => ({
  wave: { frequencyHz: 3, amplitudePercent: 60 },
  tuning: { frequencyHz: 1, amplitudePercent: 10, engaged: false },
  locks: { frequency: false, amplitude: false },
  remainingSeconds: 10,
  onTune: vi.fn(),
  onStep: () => noop,
  ...overrides,
});

describe('SignalJammerScreen (the play view)', () => {
  it('starts with a flat green jammer against the red carrier, nothing locked', () => {
    render(<SignalJammerScreen {...props()} />);
    expect(screen.getByText('Red: 3 Hz · 60% amplitude')).toBeInTheDocument();
    expect(screen.getByText('Green: flat')).toBeInTheDocument();
    expect(screen.getByText('Frequency unmatched')).toBeInTheDocument();
    expect(screen.getByText('Amplitude unmatched')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /green jammer flat/ })).toBeInTheDocument();
  });

  it('keeps the pirate headline and stakes out of the play view', () => {
    render(<SignalJammerScreen {...props()} />);
    expect(screen.queryByText('Pirate Interception!')).not.toBeInTheDocument();
    expect(screen.queryByText('At stake')).not.toBeInTheDocument();
  });

  it('shows the run clock as a meter and a readout', () => {
    render(<SignalJammerScreen {...props({ remainingSeconds: 2.5 })} />);
    expect(screen.getByText('2.5s')).toBeInTheDocument();
    const meter = screen.getByRole('progressbar', { name: 'Jamming window' });
    expect((meter.firstElementChild as HTMLElement).style.transform).toBe('translateX(-75%)');
  });

  it('shows the engaged jammer values and the locks the run reports', () => {
    render(
      <SignalJammerScreen
        {...props({
          tuning: { frequencyHz: 3.1, amplitudePercent: 58, engaged: true },
          locks: { frequency: true, amplitude: false },
        })}
      />
    );
    expect(screen.getByText('Green: 3.1 Hz · 58% amplitude')).toBeInTheDocument();
    expect(screen.getByText('Frequency locked')).toBeInTheDocument();
    expect(screen.getByText('Amplitude unmatched')).toBeInTheDocument();
  });

  it('reports each slider move for its own axis only', async () => {
    const onTune = vi.fn();
    render(<SignalJammerScreen {...props({ onTune })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Increase Jammer frequency' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase Jammer amplitude' }));
    expect(onTune.mock.calls).toEqual([[{ frequencyHz: 1.1 }], [{ amplitudePercent: 12 }]]);
  });

  it('marks the last seconds as urgent', () => {
    render(<SignalJammerScreen {...props({ remainingSeconds: 2 })} />);
    expect(screen.getByText('2.0s').parentElement?.className).toContain('bg-destructive');
  });
});

describe('the Signal Jammer dock and stage contract', () => {
  it('offers Flip a Quark with its threshold', async () => {
    const onAcceptD100Roll = vi.fn();
    render(<SIGNAL_JAMMER_UI.Dock onAcceptD100Roll={onAcceptD100Roll} onAbort={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /Flip a Quark \(50\+ evades\)/ }));
    expect(onAcceptD100Roll).toHaveBeenCalledTimes(1);
  });

  it('supplies the shared stage shell its instructions (with stakes) and result summary', () => {
    const descriptor = SIGNAL_JAMMER_UI.useInstructionsFor({
      runKey: 'container::jammer::1',
      bodyName: '',
      safety: 'Safe',
      stakes: 'Lose 2 × Gold — half of your most valuable stack',
    });
    expect(descriptor.title).toBe('Pirate Interception!');
    expect(descriptor.stakes).toBe('Lose 2 × Gold — half of your most valuable stack');
    expect(descriptor.body.join(' ')).toMatch(/within ±10%/);

    const { wave } = jammerConfigFor('container::jammer::1');
    const lost = SIGNAL_JAMMER_UI.summarizeHeld(
      {
        result: { kind: 'SIGNAL_JAMMER', context: '', won: false, finalMode: 'TIMED_OUT' },
        outcome: {
          key: 'container::jammer::1',
          finalState: { ...wave, engaged: true, mode: 'TIMED_OUT', step: 600 },
        },
      },
      'Lose 2 × Gold — half of your most valuable stack'
    );
    expect(lost).toEqual([
      'Carrier locks: frequency locked, amplitude locked.',
      'Toll taken: Lose 2 × Gold — half of your most valuable stack.',
    ]);

    const practice = SIGNAL_JAMMER_UI.summarizeHeld(
      {
        result: {
          kind: 'SIGNAL_JAMMER',
          context: '',
          won: false,
          finalMode: 'TIMED_OUT',
          practice: true,
        },
        outcome: { finalState: { ...wave, engaged: false, mode: 'TIMED_OUT', step: 600 } },
      },
      'Lose 2 × Gold — half of your most valuable stack'
    );
    expect(practice).toEqual(['Carrier locks: frequency unmatched, amplitude unmatched.']);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PirateScreen, type PirateScreenProps } from './PirateScreen';
import { SIGNAL_JAMMER_UI } from './signalJammerUi';
import { noop } from '@/lib/noop';

const props = (overrides: Partial<PirateScreenProps> = {}): PirateScreenProps => ({
  wave: { frequencyHz: 3, amplitudePercent: 60 },
  tuning: { frequencyHz: 1, amplitudePercent: 10, engaged: false },
  locks: { frequency: false, amplitude: false },
  remainingSeconds: 10,
  stakes: 'Lose 2 × Gold — half of your most valuable stack',
  onTune: vi.fn(),
  onStep: () => noop,
  ...overrides,
});

describe('PirateScreen stakes', () => {
  it('states what losing costs before the player tunes anything', () => {
    render(<PirateScreen {...props({ stakes: 'Empty hold: −5 EN' })} />);
    expect(screen.getByText('At stake')).toBeInTheDocument();
    expect(screen.getByText('Empty hold: −5 EN')).toBeInTheDocument();
    const stakes = screen.getByText('At stake');
    const jammer = screen.getByRole('heading', { name: 'Signal Jammer' });
    expect(stakes.compareDocumentPosition(jammer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('PirateScreen (Signal Jammer)', () => {
  it('starts with a flat green jammer against the red carrier, nothing locked', () => {
    render(<PirateScreen {...props()} />);
    expect(screen.getByText('Red: 3 Hz · 60% amplitude')).toBeInTheDocument();
    expect(screen.getByText('Green: flat')).toBeInTheDocument();
    expect(screen.getByText('Frequency unmatched')).toBeInTheDocument();
    expect(screen.getByText('Amplitude unmatched')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /green jammer flat/ })).toBeInTheDocument();
  });

  it('shows the run clock as a meter and a readout', () => {
    render(<PirateScreen {...props({ remainingSeconds: 2.5 })} />);
    expect(screen.getByText('2.5s')).toBeInTheDocument();
    const meter = screen.getByRole('progressbar', { name: 'Jamming window' });
    expect((meter.firstElementChild as HTMLElement).style.transform).toBe('translateX(-75%)');
  });

  it('shows the engaged jammer values and the locks the run reports', () => {
    render(
      <PirateScreen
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
    render(<PirateScreen {...props({ onTune })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Increase Jammer frequency' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase Jammer amplitude' }));
    expect(onTune.mock.calls).toEqual([[{ frequencyHz: 1.1 }], [{ amplitudePercent: 12 }]]);
  });

  it('marks the last seconds as urgent', () => {
    render(<PirateScreen {...props({ remainingSeconds: 2 })} />);
    expect(screen.getByText('2.0s').parentElement?.className).toContain('bg-destructive');
  });
});

describe('the Signal Jammer dock', () => {
  it('offers the d100 skip with its threshold', async () => {
    const onAcceptD100Roll = vi.fn();
    render(<SIGNAL_JAMMER_UI.Dock onAcceptD100Roll={onAcceptD100Roll} onAbort={vi.fn()} />);
    await userEvent.click(
      screen.getByRole('button', { name: /Roll d100 instead \(50\+ evades\)/ })
    );
    expect(onAcceptD100Roll).toHaveBeenCalledTimes(1);
  });
});

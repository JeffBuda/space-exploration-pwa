import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DebugTab } from './DebugTab';

describe('DebugTab', () => {
  it('reflects the toggle state through aria-checked', () => {
    const { rerender } = render(<DebugTab showWipFeatures={false} />);
    const toggle = screen.getByRole('switch', { name: 'Show WIP Features' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    rerender(<DebugTab showWipFeatures />);
    expect(screen.getByRole('switch', { name: 'Show WIP Features' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  it('fires onToggleShowWipFeatures once per click', async () => {
    const onToggle = vi.fn();
    render(<DebugTab showWipFeatures={false} onToggleShowWipFeatures={onToggle} />);
    await userEvent.click(screen.getByRole('switch', { name: 'Show WIP Features' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('renders credits and energy stepper inputs with correct values', () => {
    const { rerender } = render(<DebugTab credits={1234} energy={75} maxEnergy={100} />);
    // Credits input
    const creditsInput = screen.getByLabelText('Credits');
    expect(creditsInput).toHaveValue(1234);
    // Energy input
    const energyInput = screen.getByLabelText('Energy');
    expect(energyInput).toHaveValue(75);
    expect(screen.getByText('75 / 100 EN')).toBeInTheDocument();
    rerender(<DebugTab credits={0} energy={0} maxEnergy={100} />);
    expect(screen.getByLabelText('Credits')).toHaveValue(0);
    expect(screen.getByLabelText('Energy')).toHaveValue(0);
  });

  it('fires onSetCredits when credits stepper changes', async () => {
    const onSetCredits = vi.fn();
    render(<DebugTab credits={100} onSetCredits={onSetCredits} />);
    // Click the increment button for credits (first one)
    const incrementBtn = screen.getAllByLabelText('Increment')[0];
    await userEvent.click(incrementBtn);
    expect(onSetCredits).toHaveBeenCalledWith(101);
  });

  it('fires onSetEnergy when energy stepper changes', async () => {
    const onSetEnergy = vi.fn();
    render(<DebugTab energy={50} maxEnergy={100} onSetEnergy={onSetEnergy} />);
    // Click the increment button for energy (second one)
    const incrementBtn = screen.getAllByLabelText('Increment')[1];
    await userEvent.click(incrementBtn);
    expect(onSetEnergy).toHaveBeenCalledWith(51);
  });

  it('fires onSetBankruptcyCreditLimit when the bankruptcy stepper changes', async () => {
    const onSetBankruptcyCreditLimit = vi.fn();
    render(
      <DebugTab
        bankruptcyCreditLimit={-100}
        onSetBankruptcyCreditLimit={onSetBankruptcyCreditLimit}
      />
    );
    expect(screen.getByLabelText('Bankruptcy limit (CR)')).toHaveValue(-100);
    const incrementBtn = screen.getAllByLabelText('Increment')[2];
    await userEvent.click(incrementBtn);
    expect(onSetBankruptcyCreditLimit).toHaveBeenCalledWith(-99);
  });

  it('documents the default and hosts no log controls or WIP badges', () => {
    render(<DebugTab />);
    expect(
      screen.getByText('Default: Verified features only (in-memory session toggle)')
    ).toBeInTheDocument();
    for (const label of ['Copy Logs', 'Copy Error', 'Clear Logs', 'Export Logs']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(screen.queryByText('WIP')).not.toBeInTheDocument();
  });

  it('no longer renders the Show Next Step toggle', () => {
    render(<DebugTab />);
    expect(screen.queryByRole('switch', { name: 'Show Next Step' })).not.toBeInTheDocument();
  });
});

describe('DebugTab Minigames section', () => {
  it('is absent without minigame props and present with them', async () => {
    const { rerender } = render(<DebugTab />);
    expect(screen.queryByText('Minigames')).not.toBeInTheDocument();
    rerender(
      <DebugTab
        minigameDebug={{
          games: [
            {
              kind: 'SIGNAL_JAMMER',
              title: 'Pirate Ambush',
              tuned: false,
              params: [
                {
                  id: 'tolerancePercent',
                  label: 'Tolerance',
                  unit: '%',
                  min: 1,
                  max: 50,
                  default: 10,
                  value: 10,
                  effect: 'Wider locks sooner.',
                },
              ],
            },
          ],
          onSetParam: vi.fn(),
          onStart: vi.fn(),
          onReset: vi.fn(),
          prepareExport: () => Promise.resolve(new File(['{}'], 'x.json')),
        }}
      />
    );
    expect(screen.getByText('Minigames')).toBeInTheDocument();
    // Minigame sections start collapsed; expanding reveals the steppers.
    expect(screen.queryByLabelText('Pirate Ambush: Tolerance (%)')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Expand Pirate Ambush tuning' }));
    expect(screen.getByLabelText('Pirate Ambush: Tolerance (%)')).toHaveValue(10);
  });
});

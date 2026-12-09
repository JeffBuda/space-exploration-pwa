import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MinigameDebugGame, MinigameDebugProps } from '@/lib/minigameDebug.types';
import { MinigameDebugPanel } from './MinigameDebugPanel';

const lander = (tuned: boolean, value = 100): MinigameDebugGame => ({
  kind: 'MINING_PROBE_LANDER',
  title: 'Mining Probe Lander',
  tuned,
  params: [
    {
      id: 'gravityPercent',
      label: 'Gravity',
      unit: '%',
      min: 50,
      max: 300,
      default: 100,
      value,
      effect: 'Higher pulls the probe down harder.',
    },
  ],
});

function setup(games: readonly MinigameDebugGame[]) {
  const props: MinigameDebugProps = { games, onSetParam: vi.fn(), onReset: vi.fn() };
  render(<MinigameDebugPanel {...props} />);
  return props;
}

describe('MinigameDebugPanel', () => {
  it('renders nothing without games', () => {
    const { container } = render(
      <MinigameDebugPanel games={[]} onSetParam={vi.fn()} onReset={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows one stepper per parameter, at the current value, with its range and effect', () => {
    setup([lander(false, 140)]);
    expect(screen.getByLabelText('Mining Probe Lander: Gravity (%)')).toHaveValue(140);
    expect(
      screen.getByText('Higher pulls the probe down harder. Range 50 to 300, default 100.')
    ).toBeInTheDocument();
  });

  it('reports a changed value with the game and parameter it belongs to', async () => {
    const props = setup([lander(false)]);
    await userEvent.click(screen.getByRole('button', { name: 'Increment' }));
    expect(props.onSetParam).toHaveBeenCalledWith('MINING_PROBE_LANDER', 'gravityPercent', 101);
  });

  it('badges a tuned game and resets it', async () => {
    const props = setup([lander(true, 150)]);
    expect(screen.getByText('Tuned')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reset Mining Probe Lander' }));
    expect(props.onReset).toHaveBeenCalledWith('MINING_PROBE_LANDER');
  });

  it('shows no badge and a disabled reset for a game at its defaults', () => {
    setup([lander(false)]);
    expect(screen.queryByText('Tuned')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset Mining Probe Lander' })).toBeDisabled();
  });
});

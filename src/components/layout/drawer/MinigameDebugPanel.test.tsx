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

const prepare = vi.fn(() => Promise.resolve(new File(['{}'], 'minigame-x.json')));

async function expand(title: string) {
  await userEvent.click(screen.getByRole('button', { name: `Expand ${title} tuning` }));
}

function setup(games: readonly MinigameDebugGame[]) {
  const props: MinigameDebugProps = {
    games,
    onSetParam: vi.fn(),
    onStart: vi.fn(),
    onReset: vi.fn(),
    prepareExport: prepare,
  };
  render(<MinigameDebugPanel {...props} />);
  return props;
}

describe('MinigameDebugPanel', () => {
  it('renders nothing without games', () => {
    const { container } = render(
      <MinigameDebugPanel
        games={[]}
        onSetParam={vi.fn()}
        onStart={vi.fn()}
        onReset={vi.fn()}
        prepareExport={prepare}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('starts collapsed and shows one stepper per parameter when expanded', async () => {
    setup([lander(false, 140)]);
    expect(
      screen.getByRole('button', { name: 'Expand Mining Probe Lander tuning' })
    ).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Mining Probe Lander: Gravity (%)')).not.toBeInTheDocument();
    await expand('Mining Probe Lander');
    expect(
      screen.getByRole('button', { name: 'Collapse Mining Probe Lander tuning' })
    ).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Mining Probe Lander: Gravity (%)')).toHaveValue(140);
    expect(
      screen.getByText('Higher pulls the probe down harder. Range 50 to 300, default 100.')
    ).toBeInTheDocument();
  });

  it('reports a changed value with the game and parameter it belongs to', async () => {
    const props = setup([lander(false)]);
    await expand('Mining Probe Lander');
    await userEvent.click(screen.getByRole('button', { name: 'Increment' }));
    expect(props.onSetParam).toHaveBeenCalledWith('MINING_PROBE_LANDER', 'gravityPercent', 101);
  });

  it('starts a practice run of a game from its own section', async () => {
    const props = setup([lander(false)]);
    await userEvent.click(screen.getByRole('button', { name: 'Practice Mining Probe Lander' }));
    expect(props.onStart).toHaveBeenCalledWith('MINING_PROBE_LANDER');
  });

  it('badges a tuned game and resets it', async () => {
    const props = setup([lander(true, 150)]);
    expect(screen.getByText('Tuned')).toBeInTheDocument();
    await expand('Mining Probe Lander');
    await userEvent.click(screen.getByRole('button', { name: 'Reset Mining Probe Lander' }));
    expect(props.onReset).toHaveBeenCalledWith('MINING_PROBE_LANDER');
  });

  it('shows no badge and a disabled reset for a game at its defaults', async () => {
    setup([lander(false)]);
    expect(screen.queryByText('Tuned')).not.toBeInTheDocument();
    await expand('Mining Probe Lander');
    expect(screen.getByRole('button', { name: 'Reset Mining Probe Lander' })).toBeDisabled();
  });
});

describe('the export button of a game', () => {
  it('appears for any game in the list, with no per-game UI', async () => {
    const fake: MinigameDebugGame = { ...lander(false), kind: 'SIGNAL_JAMMER', title: 'Fake Game' };
    setup([lander(false), fake]);
    await expand('Mining Probe Lander');
    expect(
      screen.getByRole('button', { name: 'Export Minigame Mining Probe Lander logs' })
    ).toBeInTheDocument();
    // Accordion: opening another game closes the previous one.
    await expand('Fake Game');
    expect(
      screen.queryByRole('button', { name: 'Export Minigame Mining Probe Lander logs' })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Export Minigame Fake Game logs' })
    ).toBeInTheDocument();
  });
});

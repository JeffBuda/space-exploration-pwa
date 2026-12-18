import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MinigameResult } from '@/engine/minigames/minigame.types';
import { MinigameResults } from './MinigameResults';

const won: MinigameResult = {
  kind: 'SIGNAL_JAMMER',
  context: '',
  won: true,
  finalMode: 'JAMMED',
};
const lost: MinigameResult = { ...won, won: false, finalMode: 'TIMED_OUT' };

describe('MinigameResults', () => {
  it('a win reads SUCCESS in green with a check emblem, the mode badge, narrative and facts', () => {
    render(
      <MinigameResults
        result={won}
        lastAssist={null}
        lines={['Carrier locks: frequency locked.', 'Toll taken: none.']}
        steps={600}
      />
    );
    const results = screen.getByTestId('minigame-results');
    expect(results).toHaveAttribute('data-result', 'won');
    expect(screen.getByRole('status')).toHaveTextContent('SUCCESS');
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent('SUCCESS');
    expect(heading.className).toContain('text-success');
    expect(screen.getByTestId('minigame-result-emblem').className).toContain('bg-success-bg');
    expect(within(results).getByText('JAMMED')).toBeInTheDocument();
    expect(screen.getByText('Carrier locks: frequency locked.')).toBeInTheDocument();
    expect(screen.getByRole('term')).toHaveTextContent('Time');
    expect(screen.getByRole('definition')).toHaveTextContent('10.0 s (600 steps)');
    expect(screen.getByText('Toll taken: none.')).toBeInTheDocument();
  });

  it('a loss reads FAILED in red with a cross emblem, and needs no summary lines', () => {
    render(<MinigameResults result={lost} lastAssist={null} lines={[]} />);
    const results = screen.getByTestId('minigame-results');
    expect(results).toHaveAttribute('data-result', 'lost');
    expect(screen.getByRole('status')).toHaveTextContent('FAILED');
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveTextContent('FAILED');
    expect(heading.className).toContain('text-danger');
    expect(screen.getByTestId('minigame-result-emblem').className).toContain('bg-destructive/10');
    expect(within(results).getByText('TIMED OUT')).toBeInTheDocument();
    expect(screen.queryByRole('term')).not.toBeInTheDocument();
  });

  it('shows the Quark flip roll against its threshold, red for a failed flip', () => {
    render(
      <MinigameResults
        result={{ ...lost, finalMode: 'ASSIST' }}
        lastAssist={{ roll: 12, threshold: 50, succeeded: false }}
        lines={[]}
      />
    );
    expect(screen.getByRole('term')).toHaveTextContent('Quark flip');
    const roll = screen.getByRole('definition');
    expect(roll).toHaveTextContent('Rolled 12, needed 50+');
    expect(roll.className).toContain('text-danger');
  });

  it('shows a successful Quark flip roll in green', () => {
    render(
      <MinigameResults
        result={{ ...won, finalMode: 'ASSIST' }}
        lastAssist={{ roll: 73, threshold: 50, succeeded: true }}
        lines={[]}
      />
    );
    expect(screen.getByRole('definition').className).toContain('text-success');
  });

  it('ignores an earlier flip when the run was played out', () => {
    render(
      <MinigameResults
        result={won}
        lastAssist={{ roll: 12, threshold: 50, succeeded: false }}
        lines={[]}
      />
    );
    expect(screen.queryByText('Quark flip')).not.toBeInTheDocument();
  });
});

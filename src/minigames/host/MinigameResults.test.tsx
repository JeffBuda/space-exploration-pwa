import { render, screen } from '@testing-library/react';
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
  it("headlines the game's first summary line, in win styling, with the rest below", () => {
    render(
      <MinigameResults
        result={won}
        lastAssist={null}
        lines={['Carrier locks: frequency locked.', 'Toll taken: none.']}
        steps={600}
      />
    );
    const heading = screen.getByRole('status');
    expect(heading).toHaveTextContent('Carrier locks: frequency locked.');
    expect(heading).not.toHaveTextContent('You won');
    expect(heading.className).toContain('text-success');
    expect(screen.getByText('Outcome: Jammed')).toBeInTheDocument();
    expect(screen.getByText('Finished in 10.0 seconds (600 steps).')).toBeInTheDocument();
    expect(screen.getByText('Toll taken: none.')).toBeInTheDocument();
  });

  it('falls back to the outcome as the headline, in loss styling, when the game summarized nothing', () => {
    render(<MinigameResults result={lost} lastAssist={null} lines={[]} />);
    const heading = screen.getByRole('status');
    expect(heading).toHaveTextContent('Outcome: Timed out');
    expect(heading).not.toHaveTextContent('You lost');
    expect(heading.className).toContain('text-danger');
    expect(screen.getAllByText('Outcome: Timed out')).toHaveLength(1);
  });

  it('shows the Quark flip roll for a flipped run', () => {
    render(
      <MinigameResults
        result={{ ...lost, finalMode: 'ASSIST' }}
        lastAssist={{ roll: 12, threshold: 50, succeeded: false }}
        lines={[]}
      />
    );
    expect(screen.getByText('Quark flip: rolled 12, needed 50+.')).toBeInTheDocument();
  });
});

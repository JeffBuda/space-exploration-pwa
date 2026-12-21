import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { EndGameScreen } from './EndGameScreen';
import type { EndGameSummary } from '@/lib/endGameSummary';

const summary: EndGameSummary = {
  seed: 'sol-prime-001',
  discoveredCount: 2,
  discoveredElementIds: [1, 26],
  systemsVisited: 8,
  bodiesLanded: 3,
  contractsCompleted: 1,
  totalLoanBorrowedCredits: 250,
  totalCreditsEarned: 1234.9,
  durationLabel: '1d 2h 0m 5s',
  debugCommandUsed: false,
  pybotAssisted: false,
};

describe('EndGameScreen', () => {
  it('shows total borrowed bank-loan principal in the summary', () => {
    render(
      <EndGameScreen
        outcome="BANKRUPTCY"
        headline="Bankrupt"
        narrative="The ship is repossessed."
        summary={summary}
      />
    );
    expect(screen.getByText('Total Borrowed (Bank Loans)')).toBeInTheDocument();
    expect(screen.getByText('250 CR')).toBeInTheDocument();
  });

  it('renders the periodic table with discovered cells filled and the rest dimmed', () => {
    render(
      <EndGameScreen
        outcome="BANKRUPTCY"
        headline="Bankrupt"
        narrative="The ship is repossessed."
        summary={summary}
      />
    );
    const table = screen.getByTestId('endgame-periodic-table');
    expect(screen.getByRole('region', { name: /Periodic table: 2 of 118/ })).toBe(table);
    expect(within(table).getByLabelText('Hydrogen (H), discovered')).toBeInTheDocument();
    expect(within(table).getByLabelText('Iron (Fe), discovered')).toBeInTheDocument();
    expect(within(table).getByLabelText('Oxygen (O), not discovered')).toHaveClass('opacity-40');
    // All 118 elements are drawn, f-block included on its own rows.
    expect(table.querySelectorAll('[aria-label$="discovered"]')).toHaveLength(118);
    expect(within(table).getByLabelText('Lanthanum (La), not discovered')).toHaveStyle({
      gridRow: '9',
    });
    expect(within(table).getByText('2 / 118 discovered')).toBeInTheDocument();
  });

  it('puts the seed last in the summary and floors fractional credits', () => {
    render(
      <EndGameScreen
        outcome="BANKRUPTCY"
        headline="Bankrupt"
        narrative="The ship is repossessed."
        summary={summary}
      />
    );
    const labels = screen
      .getAllByText(/^(Seed|Time Played|Total Credits Earned|Elements Discovered)$/)
      .map((el) => el.textContent);
    expect(labels.at(-1)).toBe('Seed');
    expect(screen.getByText('sol-prime-001')).toBeInTheDocument();
    const credits = screen.getByText('Total Credits Earned').parentElement;
    expect(credits?.textContent).toContain('1,234 CR');
    expect(credits?.textContent).not.toMatch(/\.\d/);
  });

  it('makes the skull emblem big', () => {
    const { container } = render(
      <EndGameScreen
        outcome="BANKRUPTCY"
        headline="Bankrupt"
        narrative="The ship is repossessed."
        summary={summary}
      />
    );
    const emblem = container.querySelector('svg.lucide-skull')?.closest('div');
    expect(emblem).toHaveClass('h-24', 'w-24');
    expect(container.querySelector('svg.lucide-skull')).toHaveClass('h-14', 'w-14');
  });

  it.each(['CODEX_VICTORY', 'BANKRUPTCY'] as const)(
    'discloses debug mode on the %s screen only when a debug command ran',
    (outcome) => {
      const { unmount } = render(
        <EndGameScreen
          outcome={outcome}
          headline="Run over"
          narrative="The run is over."
          summary={summary}
        />
      );
      expect(screen.queryByText(/DEBUG MODE ENABLED/)).not.toBeInTheDocument();
      unmount();
      render(
        <EndGameScreen
          outcome={outcome}
          headline="Run over"
          narrative="The run is over."
          summary={{ ...summary, debugCommandUsed: true }}
        />
      );
      expect(screen.getByText(/DEBUG MODE ENABLED/)).toBeInTheDocument();
    }
  );

  it.each(['CODEX_VICTORY', 'BANKRUPTCY'] as const)(
    'shows the Automated badge on %s only when pybotAssisted is true',
    (outcome) => {
      const { unmount } = render(
        <EndGameScreen
          outcome={outcome}
          headline="Run over"
          narrative="The run is over."
          summary={summary}
        />
      );
      expect(screen.queryByTestId('automated-run-badge')).not.toBeInTheDocument();
      unmount();
      render(
        <EndGameScreen
          outcome={outcome}
          headline="Run over"
          narrative="The run is over."
          summary={{ ...summary, pybotAssisted: true }}
        />
      );
      expect(screen.getByTestId('automated-run-badge')).toHaveTextContent('Automated');
    }
  );
});

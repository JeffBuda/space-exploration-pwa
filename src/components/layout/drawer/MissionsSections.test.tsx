import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { selectAchievementsViewModel, type AchievementsViewModel } from '@/lib/achievements';
import { INITIAL_MILESTONE_COUNTERS, type MilestoneSnapshot } from '@/engine/milestoneTracker';
import { deliveryItem } from '@/test/deliveryItem';
import { MilestonesSection, NextSection } from './MissionsSections';

const FRESH: MilestoneSnapshot = {
  scannedBodyIds: [],
  discoveredElementIds: [],
  currentLocationId: 'sol',
  milestones: INITIAL_MILESTONE_COUNTERS,
  unlockedAchievementIds: [],
};
const VIEW: AchievementsViewModel = selectAchievementsViewModel(FRESH);

const PICK = {
  nodeId: 'kep',
  name: 'Kepler',
  energyCost: 4,
  newSymbols: ['He'],
  safety: { tone: 'success', label: '✓ Safe lanes' } as const,
};

describe('MilestonesSection', () => {
  it('shows the progress summary above the ordered milestone list', () => {
    render(<MilestonesSection viewModel={VIEW} />);
    expect(screen.getByText('Milestone Progress')).toBeInTheDocument();
    expect(screen.getByText('0 / 13 Unlocked')).toBeInTheDocument();
    expect(screen.getAllByText('Locked').length).toBeGreaterThan(0);
  });
});

describe('NextSection', () => {
  it('shows the next goal, the contracts in flight and Where next? with a Go button', async () => {
    const onGo = vi.fn();
    render(
      <NextSection
        viewModel={VIEW}
        contracts={[deliveryItem()]}
        whereNext={[PICK]}
        onGoToDestination={onGo}
      />
    );
    expect(screen.getByRole('region', { name: 'Next goal' })).toBeInTheDocument();
    expect(screen.getByText('Active Contracts (1 / 4)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to Kepler' }));
    expect(onGo).toHaveBeenCalledWith('kep');
  });

  it('shows Where next? only when the shell can plot a route', () => {
    const { rerender } = render(<NextSection viewModel={VIEW} whereNext={[PICK]} />);
    expect(screen.queryByRole('region', { name: 'Where next?' })).not.toBeInTheDocument();
    rerender(<NextSection viewModel={VIEW} whereNext={[PICK]} onGoToDestination={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Where next?' })).toBeInTheDocument();
  });

  it('omits the contracts when none are passed and the goal card once every milestone is done', () => {
    render(<NextSection viewModel={{ ...VIEW, nextGoal: null }} />);
    expect(screen.queryByText(/Active Contracts/)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Next goal' })).not.toBeInTheDocument();
  });
});

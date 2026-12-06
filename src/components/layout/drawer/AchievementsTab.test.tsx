/**
 * AchievementsTab (Goals drawer tab): counts, next-goal callout, ordered rows,
 * and the all-complete message.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { selectAchievementsViewModel, type AchievementsViewModel } from '@/lib/achievements';
import { INITIAL_MILESTONE_COUNTERS, type MilestoneSnapshot } from '@/engine/milestoneTracker';
import { AchievementsTab } from './AchievementsTab';

const EMPTY_SNAPSHOT: MilestoneSnapshot = {
  scannedBodyIds: [],
  discoveredElementIds: [],
  currentLocationId: 'sol',
  milestones: INITIAL_MILESTONE_COUNTERS,
  unlockedAchievementIds: [],
};

const FIRST_ORBIT_ONLY: MilestoneSnapshot = { ...EMPTY_SNAPSHOT, scannedBodyIds: ['earth-1'] };

const EVERYTHING: MilestoneSnapshot = {
  scannedBodyIds: ['earth-1'],
  discoveredElementIds: Array.from({ length: 118 }, (_, i) => i + 1),
  currentLocationId: 'alpha',
  milestones: {
    totalWarpSeconds: 3_600,
    piratesEvadedCount: 1,
    tradesCompletedCount: 1,
    safeLandingsCount: 1,
    frontierEdgesChartedCount: 5,
    multiHopCompleted: true,
    minedExoticOrRare: true,
    visitedNonSolSystem: true,
  },
  unlockedAchievementIds: [],
};

function renderTab(snapshot: MilestoneSnapshot): void {
  const viewModel: AchievementsViewModel = selectAchievementsViewModel(snapshot);
  render(<AchievementsTab viewModel={viewModel} />);
}

describe('AchievementsTab', () => {
  it('shows the unlocked count, the next goal callout, and locked rows in order', () => {
    renderTab(FIRST_ORBIT_ONLY);

    expect(screen.getByText('1 / 13 Unlocked')).toBeTruthy();
    expect(screen.getByText('Milestone Progress')).toBeTruthy();
    // Callout and row 2 both show the goal title.
    expect(screen.getAllByText('First Touchdown').length).toBe(2);
    expect(screen.getAllByText('Next Goal').length).toBeGreaterThan(0);
    expect(screen.getByText('Unlocked')).toBeTruthy();
    expect(screen.getAllByText('Locked').length).toBe(12);
    expect(screen.queryByText(/All milestones achieved/)).toBeNull();
  });

  it('marks every row unlocked and celebrates completion when all 13 are earned', () => {
    renderTab(EVERYTHING);

    expect(screen.getByText('13 / 13 Unlocked')).toBeTruthy();
    expect(screen.getAllByText('Unlocked').length).toBe(13);
    expect(screen.queryByText('Locked')).toBeNull();
    expect(screen.queryByText('Next Goal')).toBeNull();
    expect(screen.getByText(/All milestones achieved/)).toBeTruthy();
  });
});

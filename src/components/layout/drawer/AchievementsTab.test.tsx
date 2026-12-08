/**
 * AchievementsTab (Goals drawer tab): counts, next-goal callout, ordered rows,
 * and the all-complete message.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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

function renderTab(snapshot: MilestoneSnapshot, discoveredElementIds?: readonly number[]): void {
  const viewModel: AchievementsViewModel = selectAchievementsViewModel(snapshot);
  render(<AchievementsTab viewModel={viewModel} discoveredElementIds={discoveredElementIds} />);
}

describe('AchievementsTab Periodic Table (moved from the Codex tab)', () => {
  it('renders the milestones and the 118-element grid together', () => {
    renderTab(FIRST_ORBIT_ONLY, [1, 26]);

    expect(screen.getByText('Milestone Progress')).toBeInTheDocument();
    const codex = screen.getByRole('region', { name: 'Discovery Codex' });
    expect(within(codex).getByText('2 / 118')).toBeInTheDocument();
    expect(within(codex).getByText('118 elements · H → Og')).toBeInTheDocument();
    expect(codex.querySelectorAll('[title*="("]')).toHaveLength(118);
  });

  it('highlights discovered elements and shows atomic number, name and symbol', () => {
    renderTab(FIRST_ORBIT_ONLY, [26]);

    const iron = screen.getByTitle('26: Iron (Fe)');
    expect(iron).toHaveTextContent('Fe');
    expect(iron).toHaveClass('bg-success-bg/40');
    expect(screen.getByTitle('1: Hydrogen (H)')).not.toHaveClass('bg-success-bg/40');
  });

  it('marks hinted undiscovered elements with the caution tone and a title note', () => {
    const viewModel = selectAchievementsViewModel(FIRST_ORBIT_ONLY);
    render(
      <AchievementsTab viewModel={viewModel} discoveredElementIds={[26]} hintedElementIds={[29]} />
    );

    const copper = screen.getByTitle('29: Copper (Cu) - hinted nearby');
    expect(copper).toHaveClass('bg-warning-bg/40');
    expect(screen.getByTitle('1: Hydrogen (H)')).not.toHaveClass('bg-warning-bg/40');
  });

  it('defaults to an empty grid and celebrates a complete Codex', () => {
    renderTab(FIRST_ORBIT_ONLY);
    expect(screen.getByText('0 / 118')).toBeInTheDocument();
    expect(screen.queryByText('ENDLESS MODE UNLOCKED')).not.toBeInTheDocument();
  });

  it('shows Endless Mode unlocked at 118 / 118', () => {
    renderTab(EVERYTHING, EVERYTHING.discoveredElementIds);
    expect(screen.getByText('118 / 118')).toBeInTheDocument();
    expect(screen.getByText('ENDLESS MODE UNLOCKED')).toBeInTheDocument();
  });

  it('is one scroll surface: the milestone list has no nested scroll area', () => {
    renderTab(FIRST_ORBIT_ONLY);
    expect(document.querySelector('[class*="max-h-[400px]"]')).toBeNull();
  });
});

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

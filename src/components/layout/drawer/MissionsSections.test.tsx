import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { selectAchievementsViewModel, type AchievementsViewModel } from '@/lib/achievements';
import { noop } from '@/lib/noop';
import { INITIAL_MILESTONE_COUNTERS, type MilestoneSnapshot } from '@/engine/milestoneTracker';
import { deliveryItem } from '@/test/deliveryItem';
import { MilestoneDetail, MilestonesSection, NextSection } from './MissionsSections';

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

  it("opens the tapped milestone's detail modal, and closes it with Done", async () => {
    render(<MilestonesSection viewModel={VIEW} />);
    await userEvent.click(screen.getByRole('button', { name: /First Orbit/ }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'First Orbit' })).toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(VIEW.items[0].spec.mission)).toBeInTheDocument();
    expect(within(dialog).getByText(VIEW.items[0].spec.howItHelps)).toBeInTheDocument();
    expect(within(dialog).getByText('Locked')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the detail modal via the header close button', async () => {
    render(<MilestonesSection viewModel={VIEW} />);
    await userEvent.click(screen.getByRole('button', { name: /First Orbit/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const closeButtons = screen.getAllByRole('button', { name: /close/i });
    await userEvent.click(closeButtons[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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

  it('completes a due delivery from the Next sub-tab, and only where it can be handed in', async () => {
    const onComplete = vi.fn();
    const ready = deliveryItem({ atDestination: true });
    render(<NextSection viewModel={VIEW} contracts={[ready]} onComplete={onComplete} />);
    await userEvent.click(screen.getByRole('button', { name: /^Complete Delivery/ }));
    expect(onComplete).toHaveBeenCalledWith(ready.contract.id);
  });

  it('leaves a contract bound elsewhere, or a Next sub-tab without a handler, with no button', () => {
    const { rerender } = render(
      <NextSection viewModel={VIEW} contracts={[deliveryItem()]} onComplete={vi.fn()} />
    );
    expect(screen.queryByRole('button', { name: /^Complete Delivery/ })).not.toBeInTheDocument();
    rerender(<NextSection viewModel={VIEW} contracts={[deliveryItem({ atDestination: true })]} />);
    expect(screen.queryByRole('button', { name: /^Complete Delivery/ })).not.toBeInTheDocument();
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

describe('MilestoneDetail', () => {
  for (const item of VIEW.items) {
    it(`renders the mission and why it matters for ${item.spec.title}`, () => {
      render(<MilestoneDetail item={item} onClose={noop} />);
      expect(screen.getByRole('heading', { name: item.spec.title })).toBeInTheDocument();
      expect(screen.getByText(item.spec.mission)).toBeInTheDocument();
      expect(screen.getByText(item.spec.howItHelps)).toBeInTheDocument();
      expect(screen.getByText(item.unlocked ? 'Achieved' : 'Locked')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    });
  }
});

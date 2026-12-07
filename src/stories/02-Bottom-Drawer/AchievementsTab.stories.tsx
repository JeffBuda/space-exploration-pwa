import type { Meta, StoryObj } from '@storybook/react';
import { AchievementsTab } from '@/components/layout/drawer/AchievementsTab';
import { INITIAL_MILESTONE_COUNTERS, type MilestoneSnapshot } from '@/engine/milestoneTracker';
import { selectAchievementsViewModel } from '@/lib/achievements';

const meta: Meta<typeof AchievementsTab> = {
  title: '02-Bottom-Drawer/AchievementsTab (Goals)',
  component: AchievementsTab,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone14' } },
};

export default meta;
type Story = StoryObj<typeof AchievementsTab>;

const FRESH: MilestoneSnapshot = {
  scannedBodyIds: [],
  discoveredElementIds: [],
  currentLocationId: 'sol',
  milestones: INITIAL_MILESTONE_COUNTERS,
  unlockedAchievementIds: [],
};

const MID_GAME: MilestoneSnapshot = {
  ...FRESH,
  scannedBodyIds: ['earth-1'],
  discoveredElementIds: [1, 6, 8, 26, 79],
  milestones: { ...INITIAL_MILESTONE_COUNTERS, safeLandingsCount: 1, tradesCompletedCount: 2 },
};

/** The full 390×844 portrait drawer panel: milestones first, Periodic Table below. */
function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto h-dvh w-full max-w-[390px] overflow-y-auto overscroll-contain border border-border bg-background p-2">
      {children}
    </div>
  );
}

export const FreshRun: Story = {
  name: 'Fresh run (0 / 118)',
  render: () => (
    <Phone>
      <AchievementsTab viewModel={selectAchievementsViewModel(FRESH)} discoveredElementIds={[]} />
    </Phone>
  ),
};

export const MidGame: Story = {
  name: 'Mid game (milestones + 5 / 118)',
  render: () => (
    <Phone>
      <AchievementsTab
        viewModel={selectAchievementsViewModel(MID_GAME)}
        discoveredElementIds={MID_GAME.discoveredElementIds}
      />
    </Phone>
  ),
};

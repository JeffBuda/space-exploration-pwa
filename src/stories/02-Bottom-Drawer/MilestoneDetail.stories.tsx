import type { Meta, StoryObj } from '@storybook/react';
import { INITIAL_MILESTONE_COUNTERS, type MilestoneSnapshot } from '@/engine/milestoneTracker';
import { selectAchievementsViewModel } from '@/lib/achievements';
import { noop } from '@/lib/noop';
import { MilestoneDetail } from '@/components/layout/drawer/MissionsSections';

const meta: Meta<typeof MilestoneDetail> = {
  title: '02-Bottom-Drawer/Milestone Detail',
  component: MilestoneDetail,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen', viewport: { defaultViewport: 'iphone15' } },
};

export default meta;
type Story = StoryObj<typeof MilestoneDetail>;

const FRESH: MilestoneSnapshot = {
  scannedBodyIds: [],
  discoveredElementIds: [],
  currentLocationId: 'sol',
  milestones: INITIAL_MILESTONE_COUNTERS,
  unlockedAchievementIds: [],
};

const FIRST = selectAchievementsViewModel(FRESH).items[0];

export const Locked: Story = {
  name: 'Locked milestone',
  render: () => <MilestoneDetail item={FIRST} onClose={noop} />,
};

export const Achieved: Story = {
  name: 'Unlocked milestone',
  render: () => {
    const viewModel = selectAchievementsViewModel({
      ...FRESH,
      unlockedAchievementIds: ['first-orbit', 'first-touchdown'],
    });
    return <MilestoneDetail item={viewModel.items[0]} onClose={noop} />;
  },
};

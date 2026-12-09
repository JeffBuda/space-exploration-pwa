import type { Meta, StoryObj } from '@storybook/react';
import { AchievementsTab } from '@/components/layout/drawer/AchievementsTab';
import { INITIAL_MILESTONE_COUNTERS, type MilestoneSnapshot } from '@/engine/milestoneTracker';
import { selectAchievementsViewModel } from '@/lib/achievements';
import { noop } from '@/lib/noop';
import type { CodexHint, WhereNextView } from '@/lib/codexView';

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

const PICKS: WhereNextView[] = [
  {
    nodeId: 'kepler',
    name: 'Kepler',
    energyCost: 4,
    newSymbols: ['S', 'Ti'],
    safety: { tone: 'success', label: '✓ Safe lanes' },
  },
  {
    nodeId: 'born',
    name: 'Born',
    energyCost: 6.5,
    newSymbols: ['Kr'],
    safety: { tone: 'caution', label: '1 unexplored lane' },
  },
  {
    nodeId: 'messier',
    name: 'Messier',
    energyCost: 9,
    newSymbols: ['Ca', 'Cr'],
    safety: { tone: 'danger', label: '☠ 1 pirated lane' },
  },
];

const HINTS: Record<number, CodexHint> = {
  16: { systemName: 'Kepler', energyCost: 4 },
  22: { systemName: 'Kepler', energyCost: 4 },
  36: { systemName: 'Born', energyCost: 6.5 },
};

export const WhereNext: Story = {
  name: 'Where next? (picks, hints, zoomable table)',
  render: () => (
    <Phone>
      <AchievementsTab
        viewModel={selectAchievementsViewModel(MID_GAME)}
        discoveredElementIds={MID_GAME.discoveredElementIds}
        hintedElementIds={[16, 22, 36]}
        hintSources={HINTS}
        whereNext={PICKS}
        onGoToDestination={noop}
      />
    </Phone>
  ),
};

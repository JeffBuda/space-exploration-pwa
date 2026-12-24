import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ShellSubTabBar } from '@/components/layout/drawer/ShellSubTabBar';
import type { DrawerTabId } from '@/lib/featureFlags';
import type { ShellTabId } from '@/lib/shellTabs';

interface ControlledSubTabsProps {
  tab: ShellTabId;
  initialPanel: DrawerTabId;
  showDeveloper?: boolean;
  badges?: Partial<Record<DrawerTabId, number>>;
}

/** The sub-tab row with its selection held locally, so the pills can be clicked in Storybook. */
function ControlledSubTabs({ tab, initialPanel, showDeveloper, badges }: ControlledSubTabsProps) {
  const [panel, setPanel] = useState<DrawerTabId>(initialPanel);
  return (
    <div className="w-full max-w-md border border-border bg-background">
      <ShellSubTabBar
        tab={tab}
        panel={panel}
        showDeveloper={showDeveloper}
        badges={badges}
        onPanelChange={setPanel}
      />
      <p className="p-2 text-label text-muted-foreground">Showing: {panel}</p>
    </div>
  );
}

const meta: Meta<typeof ControlledSubTabs> = {
  title: '02-Bottom-Drawer/ShellSubTabBar',
  component: ControlledSubTabs,
  tags: ['autodocs'],
  parameters: { layout: 'padded', viewport: { defaultViewport: 'iphone15' } },
};

export default meta;
type Story = StoryObj<typeof ControlledSubTabs>;

export const MissionsMilestonesNextElements: Story = {
  args: { tab: 'missions', initialPanel: 'achievements' },
};

export const CommsStarBotLogFinancials: Story = {
  args: { tab: 'comms', initialPanel: 'chat' },
};

export const CommsWithBotFaults: Story = {
  args: { tab: 'comms', initialPanel: 'hackedBots', badges: { hackedBots: 2 } },
};

export const GameWithDeveloper: Story = {
  args: { tab: 'game', initialPanel: 'game', showDeveloper: true },
};

export const GameWithoutDeveloper: Story = {
  args: { tab: 'game', initialPanel: 'game', showDeveloper: false },
};

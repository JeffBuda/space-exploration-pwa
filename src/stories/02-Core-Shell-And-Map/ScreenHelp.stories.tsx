import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { ScreenHelpButton } from '@/components/layout/ScreenHelp';
import { Screen } from '@/components/layout/Screen';
import { noop } from '@/lib/noop';
import { SCREEN_HELP_CONTENT, TAB_HELP_CONTENT } from '@/lib/screenHelpContent';

type HelpDemoProps = Omit<ComponentProps<typeof ScreenHelpButton>, 'open' | 'onOpenChange'>;

/** Owns the dialog state the way a screen does, so each story can open and close the help. */
function ScreenHelpDemo(props: HelpDemoProps) {
  const [open, setOpen] = useState(false);
  return <ScreenHelpButton {...props} open={open} onOpenChange={setOpen} />;
}

const meta: Meta<typeof ScreenHelpButton> = {
  title: '02-Core-Shell-And-Map/ScreenHelp',
  component: ScreenHelpButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**ScreenHelpButton**: the HUD `Help` pill. Tapping it opens a dialog with the guidance registered for the current screen in `src/lib/screenHelpContent.ts` (`resolveScreenHelp`), titled by the screen name already shown in the HUD. While a bottom-drawer sub-tab is expanded, its guidance (`TAB_HELP_CONTENT`, one entry per sub-tab) overrides the screen guidance instead; closing the dialog leaves the expanded drawer untouched. The copy stays under 90 words. The StarBot sub-tab adds every StarBot command example, grouped by intent, in a scrolling area above the OK button. With tutorial mode on, the screen guidance also carries an "I understand this screen" check that OK saves.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ScreenHelpButton>;

export const _01_SpaceportArrival: Story = {
  name: '01_SpaceportArrival',
  args: { content: SCREEN_HELP_CONTENT['spaceport-welcome'], title: 'Spaceport Arrival' },
  render: (args) => (
    <div className="flex justify-end p-4">
      <ScreenHelpDemo {...args} />
    </div>
  ),
};

export const _02_StarSystem: Story = {
  name: '02_StarSystem',
  args: { content: SCREEN_HELP_CONTENT['star-system-hub'], title: 'Star System' },
  render: (args) => (
    <div className="flex justify-end p-4">
      <ScreenHelpDemo {...args} />
    </div>
  ),
};

export const _03_Fallback: Story = {
  name: '03_Fallback',
  args: { content: SCREEN_HELP_CONTENT.fallback, title: 'Help' },
  render: (args) => (
    <div className="flex justify-end p-4">
      <ScreenHelpDemo {...args} />
    </div>
  ),
};

export const _04_ExpandedDrawerHold: Story = {
  name: '04_ExpandedDrawerHold',
  render: () => (
    <Screen
      hudTitle="Star System"
      systemName="Sol"
      credits={120}
      energy={80}
      screenHelp={SCREEN_HELP_CONTENT['star-system-hub']}
      drawerState="fullscreen"
      activeTab="cargo"
      drawerData={{ cargoHold: [] }}
    >
      <p className="p-4">The Hold tab is expanded over this screen.</p>
    </Screen>
  ),
};

export const _05_StarBotCommandExamples: Story = {
  name: '05_StarBotCommandExamples',
  args: {
    content: SCREEN_HELP_CONTENT.fallback,
    title: 'StarBot',
    tabHelp: TAB_HELP_CONTENT.chat,
  },
  render: (args) => (
    <div className="flex justify-end p-4">
      <ScreenHelpDemo {...args} />
    </div>
  ),
};

export const _06_TutorialCheck: Story = {
  name: '06_TutorialCheck',
  args: {
    content: SCREEN_HELP_CONTENT['spaceport-welcome'],
    title: 'Spaceport Arrival',
    tutorial: { understood: false, onUnderstoodChange: noop },
  },
  render: (args) => (
    <div className="flex justify-end p-4">
      <ScreenHelpDemo {...args} />
    </div>
  ),
};

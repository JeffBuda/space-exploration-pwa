import type { Meta, StoryObj } from '@storybook/react';
import { ScreenHelpButton } from '@/components/layout/ScreenHelp';
import { SCREEN_HELP_CONTENT } from '@/lib/screenHelpContent';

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
          '**ScreenHelpButton**: the HUD `Help` pill. Tapping it opens a bottom sheet with the guidance registered for the current screen in `src/lib/screenHelpContent.ts` (`resolveScreenHelp`), titled by the screen name already shown in the HUD. The copy stays under 90 words so the sheet fits a small phone without scrolling.',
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
      <ScreenHelpButton {...args} />
    </div>
  ),
};

export const _02_StarSystem: Story = {
  name: '02_StarSystem',
  args: { content: SCREEN_HELP_CONTENT['star-system-hub'], title: 'Star System' },
  render: (args) => (
    <div className="flex justify-end p-4">
      <ScreenHelpButton {...args} />
    </div>
  ),
};

export const _03_Fallback: Story = {
  name: '03_Fallback',
  args: { content: SCREEN_HELP_CONTENT.fallback, title: 'Help' },
  render: (args) => (
    <div className="flex justify-end p-4">
      <ScreenHelpButton {...args} />
    </div>
  ),
};

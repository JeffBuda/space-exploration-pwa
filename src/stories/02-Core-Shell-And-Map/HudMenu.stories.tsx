import type { Meta, StoryObj } from '@storybook/react';
import { HudMenu } from '@/components/layout/HudMenu';

const meta: Meta<typeof HudMenu> = {
  title: '02-Core-Shell-And-Map/HudMenu',
  component: HudMenu,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**HudMenu**: the phone HUD `⋯` button. It opens an iOS-style bottom sheet whose Settings-style rows lead to Game and Developer, which no longer sit on the tab bar. Hidden at 1280px and wider, where the docked console keeps those tabs.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof HudMenu>;

export const _01_GameAndDeveloper: Story = {
  name: '01_GameAndDeveloper',
  args: {
    panels: ['game', 'debug'],
    renderPanel: (panel) => <p className="text-sm">{panel} panel content</p>,
  },
  render: (args) => (
    <div className="flex justify-end p-4">
      <HudMenu {...args} />
    </div>
  ),
};

export const _02_SinglePanelLongContent: Story = {
  name: '02_SinglePanelLongContent',
  args: {
    panels: ['debug'],
    renderPanel: () => (
      <p className="text-sm">
        A deliberately long panel body with a great deal of explanatory text, large numbers such as
        999999999 credits, and a multiline warning, to prove the sheet scrolls internally instead of
        pushing content under the home indicator on a short viewport.
      </p>
    ),
  },
  render: (args) => (
    <div className="flex justify-end p-4">
      <HudMenu {...args} />
    </div>
  ),
};

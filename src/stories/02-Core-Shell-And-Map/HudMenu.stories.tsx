import type { Meta, StoryObj } from '@storybook/react';
import { HudMenu } from '@/components/layout/HudMenu';

const meta: Meta<typeof HudMenu> = {
  title: '02-Core-Shell-And-Map/HudMenu',
  component: HudMenu,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**HudMenu**: the phone HUD `⋯` button. It opens a sheet that leads to Game and Developer, which no longer sit on the tab bar. Hidden at 1280px and wider, where the docked console keeps those tabs.',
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

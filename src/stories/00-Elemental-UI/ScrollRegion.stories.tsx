import type { Meta, StoryObj } from '@storybook/react';
import { ScrollRegion } from '@/components/ui/ScrollRegion';

const meta: Meta<typeof ScrollRegion> = {
  title: '00-Elemental-UI/ScrollRegion',
  component: ScrollRegion,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**ScrollRegion**: a keyboard-focusable scroll pane (axe scrollable-region-focusable) with a visible focus ring. The caller names it and supplies the layout classes.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ScrollRegion>;

export const _01_Focusable: Story = {
  name: '01_Focusable',
  render: () => (
    <div className="p-4">
      <ScrollRegion aria-label="Example list" className="h-40 overflow-y-auto rounded-lg border">
        {Array.from({ length: 20 }, (_, i) => (
          <p key={i} className="px-3 py-1 text-sm">
            Row {i + 1}
          </p>
        ))}
      </ScrollRegion>
    </div>
  ),
};

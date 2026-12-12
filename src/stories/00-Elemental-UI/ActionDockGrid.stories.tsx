import type { Meta, StoryObj } from '@storybook/react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';

const meta: Meta<typeof ActionDockGrid> = {
  title: '00-Elemental-UI/ActionDockGrid',
  component: ActionDockGrid,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**ActionDockGrid**: lays an action dock’s CTAs out two per row. Children go secondary-first with the primary CTA last (bottom-right); a Back CTA in `DockBack` lands bottom-left of the last row. The `gap-1` spacing is the deliberate compact dock exception (see the BT-8 spacing contracts).',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ActionDockGrid>;

export const _01_TwoPerRow: Story = {
  name: '01_TwoPerRow',
  render: () => (
    <div className="p-4">
      <ActionDockGrid>
        <ActionButton variant="secondary">Secondary</ActionButton>
        <DockBack>
          <ActionButton variant="outline">Back</ActionButton>
        </DockBack>
        <ActionButton>Primary</ActionButton>
      </ActionDockGrid>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Three CTAs: Secondary top-left, Back bottom-left, Primary bottom-right — the dock order every game screen uses.',
      },
    },
  },
};

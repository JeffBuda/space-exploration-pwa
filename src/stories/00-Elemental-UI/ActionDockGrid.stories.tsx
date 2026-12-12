import type { Meta, StoryObj } from '@storybook/react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ActionDockGrid, DockBack } from '@/components/elements/ActionDockGrid';
import { ADV_LONG_LABEL } from '@/stories/adversarialContent';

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

export const _02_AdversarialContent: Story = {
  name: '02_AdversarialContent',
  render: () => (
    <div className="p-4">
      <ActionDockGrid>
        <ActionButton variant="secondary">Return to previous screen without saving</ActionButton>
        <DockBack>
          <ActionButton variant="outline">Go back to the star map</ActionButton>
        </DockBack>
        <ActionButton>{ADV_LONG_LABEL}</ActionButton>
      </ActionDockGrid>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic labels on every dock slot, including Back. Two-per-row cells must keep their labels inside their cell and the 44px floor; the dock must not resize its siblings. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};

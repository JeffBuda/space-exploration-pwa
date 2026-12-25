import type { Meta, StoryObj } from '@storybook/react';
import { ColonyRemoveConfirm } from '@/components/screens/ColonyRemoveConfirm';

const meta: Meta<typeof ColonyRemoveConfirm> = {
  title: '01-Screens/ColonyRemoveConfirm',
  component: ColonyRemoveConfirm,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: 'Asks before an active colony is removed. The upfront cost is not refunded.',
      },
    },
  },
  args: {
    open: true,
    onOpenChange: () => {},
    onConfirm: () => {},
    bodyName: 'Drake e',
  },
};

export default meta;
type Story = StoryObj<typeof ColonyRemoveConfirm>;

export const RemoveActiveColony: Story = {};

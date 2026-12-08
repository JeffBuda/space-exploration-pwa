import type { Meta, StoryObj } from '@storybook/react';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { noop } from '@/lib/noop';

const meta: Meta<typeof ConfirmAction> = {
  title: '00-Elemental-UI/ConfirmAction',
  component: ConfirmAction,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          '**ConfirmAction**: a trigger `ActionButton` that opens a `ModalSheet` confirmation before a destructive action runs. Owns its open/closed state; Cancel, Esc and the scrim do nothing. Used by Emergency drop (warp) and New Run (Victory, Game tab).',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ConfirmAction>;

export const _01_EmergencyDrop: Story = {
  name: '01_EmergencyDrop',
  args: {
    label: 'Emergency drop…',
    variant: 'ghost',
    title: 'Emergency drop?',
    description:
      'Return to Sol? Energy already spent on this leg is not refunded and your route is cleared.',
    confirmLabel: 'Drop out',
    tone: 'default',
    onConfirm: noop,
  },
};

export const _02_NewRunDanger: Story = {
  name: '02_NewRunDanger',
  args: {
    label: 'Start New Run…',
    variant: 'destructive',
    title: 'Start a new run?',
    description: 'This erases your current save and starts a new galaxy.',
    confirmLabel: 'Erase & start new run',
    tone: 'danger',
    onConfirm: noop,
  },
};

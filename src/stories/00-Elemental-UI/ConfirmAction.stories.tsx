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
          '**ConfirmAction**: a trigger `ActionButton` that opens a `ModalSheet` confirmation before a destructive action runs. Owns its open/closed state; Cancel, Esc and the scrim do nothing. Used by New Run (Victory, Game tab).',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ConfirmAction>;

export const _01_NewRunDanger: Story = {
  name: '01_NewRunDanger',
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

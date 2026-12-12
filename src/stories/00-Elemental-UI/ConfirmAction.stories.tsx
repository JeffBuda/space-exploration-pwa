import type { Meta, StoryObj } from '@storybook/react';
import { ConfirmAction } from '@/components/elements/ConfirmAction';
import { noop } from '@/lib/noop';
import { ADV_LONG_LABEL, ADV_MULTILINE_ERROR } from '@/stories/adversarialContent';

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

export const _02_AdversarialContent: Story = {
  name: '02_AdversarialContent',
  args: {
    label: ADV_LONG_LABEL,
    variant: 'destructive',
    title: ADV_LONG_LABEL,
    description: ADV_MULTILINE_ERROR,
    confirmLabel: ADV_LONG_LABEL,
    tone: 'danger',
    onConfirm: noop,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic trigger, title, and confirm labels plus multiline body copy. Open the sheet: the dialog stays contained, the body wraps, and the confirm CTA stays reachable. Fixtures: `src/stories/adversarialContent.ts`.',
      },
    },
  },
};

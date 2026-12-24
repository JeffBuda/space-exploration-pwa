import type { Meta, StoryObj } from '@storybook/react';
import { ColonyCriteriaModal } from '@/components/screens/ColonyCriteriaModal';
import type { ColonyCriterion, ColonyCriterionId } from '@/engine/colony.types';

const LABELS: Record<ColonyCriterionId, string> = {
  orbiting: 'Orbiting this body',
  'no-colony': 'No colony on it yet',
  'no-other-build': 'No other colony being built',
  funds: '500 CR upfront',
};

function criteria(unmet: Partial<Record<ColonyCriterionId, string>>): ColonyCriterion[] {
  return (Object.keys(LABELS) as ColonyCriterionId[]).map((id) => {
    const reason = unmet[id] ?? null;
    return { id, label: LABELS[id], met: reason === null, reason };
  });
}

const meta: Meta<typeof ColonyCriteriaModal> = {
  title: '01-Screens/ColonyCriteriaModal',
  component: ColonyCriteriaModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Shown when Establish Colony is pressed on a body that fails a rule. Explains what a mining colony is and lists every rule as Met or Not yet, with the reason for each unmet one.',
      },
    },
  },
  args: {
    open: true,
    onOpenChange: () => {},
    bodyName: 'Planck-4 c',
    criteria: criteria({}),
  },
};

export default meta;
type Story = StoryObj<typeof ColonyCriteriaModal>;

export const NotEnoughCredits: Story = {
  args: {
    criteria: criteria({
      funds: 'Establishing a colony costs 500 CR; you have 120 CR.',
    }),
  },
};

export const AnotherBuildRunning: Story = {
  args: {
    criteria: criteria({
      'no-other-build': 'An establishment is already in progress on Drake e.',
    }),
  },
};

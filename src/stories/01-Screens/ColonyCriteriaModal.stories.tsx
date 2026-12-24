import type { Meta, StoryObj } from '@storybook/react';
import { ColonyCriteriaModal } from '@/components/screens/ColonyCriteriaModal';
import type { ColonyCriterion, ColonyCriterionId } from '@/engine/colony.types';

const LABELS: Record<ColonyCriterionId, string> = {
  orbiting: 'Orbiting this body',
  scanned: 'Scanned',
  safe: 'Body is Safe',
  minable: 'Has minable elements',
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

export const NotScannedYet: Story = {
  args: {
    criteria: criteria({
      scanned: 'Scan Planck-4 c first — say "scan".',
      safe: 'Scan Planck-4 c to learn whether it is Safe.',
      minable: 'Scan Planck-4 c to see its minable elements.',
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

import type { Meta, StoryObj } from '@storybook/react';
import { NextStepModal } from '@/components/layout/NextStepModal';
import { NextStepPill } from '@/components/layout/NextStepPill';
import { noop } from '@/lib/noop';

const GO_STEP = {
  title: 'Scan Cantor b',
  detail: 'New: Fe, Ni',
  explanation: 'Orbit Cantor b and run a surface scan to reveal what elements it holds.',
  missionConnection: 'Every scan fills in the Codex and unlocks mining targets.',
  primaryLabel: 'Scan body',
  onPress: noop,
};

const meta: Meta<typeof NextStepPill> = {
  title: '02-Core-Shell-And-Map/NextStepPill',
  component: NextStepPill,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**NextStepPill**: the HUD `Next?` pill. Tapping it opens a modal that names the single most useful next step, says why it matters and, when the step has somewhere to go, goes there. It replaces the one-line Next strip above the action dock.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof NextStepPill>;

export const Pill: Story = { args: { step: GO_STEP } };

export const ModalWithAction: Story = {
  name: 'Modal: step with somewhere to go',
  render: () => <NextStepModal open onOpenChange={noop} step={GO_STEP} />,
};

export const ModalNoteOnly: Story = {
  name: 'Modal: step with nowhere to go',
  render: () => (
    <NextStepModal
      open
      onOpenChange={noop}
      step={{
        title: 'Mine Fe',
        detail: 'Hold the tap to mine',
        explanation: 'Mining runs while you hold the tap. Each cycle adds one unit to your hold.',
        missionConnection: 'Mined elements count toward the Codex and your end-game funds.',
      }}
    />
  ),
};

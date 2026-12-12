import type { Meta, StoryObj } from '@storybook/react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { Activity, AlertTriangle, CircleDot, CheckCircle2 } from 'lucide-react';

const meta: Meta<typeof StatusBadge> = {
  title: '00-Elemental-UI/StatusBadge',
  component: StatusBadge,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**StatusBadge**: Elemental badge solving status/tier/label problems. Built on shadcn/ui Badge variants plus semantic status tones and optional lucide-react icons. Tones are colour roles: neutral, action, success, caution, danger. Text is the 12px label role.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof StatusBadge>;

export const _01_BadgeVariants: Story = {
  name: '01_BadgeVariants',
  render: () => (
    <div className="flex flex-wrap gap-2 p-4">
      <StatusBadge tone="neutral">Neutral</StatusBadge>
      <StatusBadge tone="action">Action</StatusBadge>
      <StatusBadge tone="success">Success</StatusBadge>
      <StatusBadge tone="caution">Caution</StatusBadge>
      <StatusBadge tone="danger">Danger</StatusBadge>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Colour roles: neutral for counts, tiers and labels; action only for selected or primary; success for safe and ready; caution for warnings; danger for hostile or destructive.',
      },
    },
  },
};

export const _02_SemanticStatus: Story = {
  name: '02_SemanticStatus',
  render: () => (
    <div className="flex flex-col gap-3 p-4">
      <StatusBadge tone="success">Safe</StatusBadge>
      <StatusBadge tone="neutral">Inactive</StatusBadge>
      <StatusBadge tone="caution">Low energy</StatusBadge>
      <StatusBadge tone="danger">Pirates</StatusBadge>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story: 'Status wording mapped onto the success, neutral, caution and danger roles.',
      },
    },
  },
};

export const _04_LongLabel: Story = {
  name: '04_LongLabel',
  render: () => (
    <div className="w-36 p-4">
      <StatusBadge tone="caution">Route compromised — pirates ahead</StatusBadge>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9; BT-7 stress story): a long label inside a narrow 144px slot. The badge must stay inside its slot and truncate the visible text intentionally, with the full label carried by `title`.',
      },
    },
  },
};

export const _03_TiersAndIcon: Story = {
  name: '03_TiersAndIcon',
  render: () => (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <StatusBadge tone="neutral" icon={<CircleDot className="h-3.5 w-3.5" />}>
          Level 1
        </StatusBadge>
        <StatusBadge tone="neutral" icon={<CircleDot className="h-3.5 w-3.5" />}>
          Level 2
        </StatusBadge>
        <StatusBadge tone="neutral" icon={<CircleDot className="h-3.5 w-3.5" />}>
          Level 3
        </StatusBadge>
      </div>
      <StatusBadge tone="success" icon={<Activity className="h-3.5 w-3.5" />} compact>
        Status Label
      </StatusBadge>
      <StatusBadge tone="caution" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        Alert
      </StatusBadge>
      <StatusBadge tone="neutral" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
        Confirmed
      </StatusBadge>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Level tiers (Level 1-5) with leading icons, compact layout (badge height h-7, text-label), icon-paired badge. Neutral Status Label.',
      },
    },
  },
};

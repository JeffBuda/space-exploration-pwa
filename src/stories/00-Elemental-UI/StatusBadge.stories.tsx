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
          '**StatusBadge**: Elemental badge solving status/tier/label problems. Built on shadcn/ui Badge variants plus semantic status tones and optional lucide-react icons. Covers default, secondary, outline, destructive, and semantic status/tier variants (Level 1-5, Active, Inactive, Alert) with compact and icon-paired layouts.',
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
      <StatusBadge tone="default">Default</StatusBadge>
      <StatusBadge tone="secondary">Secondary</StatusBadge>
      <StatusBadge tone="outline">Outline</StatusBadge>
      <StatusBadge tone="destructive">Destructive</StatusBadge>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Standard shadcn/ui Badge variants via StatusBadge tones: default, secondary, outline, destructive.',
      },
    },
  },
};

export const _02_SemanticStatus: Story = {
  name: '02_SemanticStatus',
  render: () => (
    <div className="flex flex-col gap-3 p-4">
      <StatusBadge tone="active">Active</StatusBadge>
      <StatusBadge tone="inactive">Inactive</StatusBadge>
      <StatusBadge tone="alert">Alert</StatusBadge>
      <StatusBadge tone="destructive">Destructive</StatusBadge>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Semantic status tones: Active, Inactive, Alert. Badge renders with success/inactive/warning semantic colors.',
      },
    },
  },
};

export const _03_TiersAndIcon: Story = {
  name: '03_TiersAndIcon',
  render: () => (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <StatusBadge tone="default" icon={<CircleDot className="h-3.5 w-3.5" />}>
          Level 1
        </StatusBadge>
        <StatusBadge tone="default" icon={<CircleDot className="h-3.5 w-3.5" />}>
          Level 2
        </StatusBadge>
        <StatusBadge tone="default" icon={<CircleDot className="h-3.5 w-3.5" />}>
          Level 3
        </StatusBadge>
      </div>
      <StatusBadge tone="active" icon={<Activity className="h-3.5 w-3.5" />} compact>
        Status Label
      </StatusBadge>
      <StatusBadge tone="alert" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        Alert
      </StatusBadge>
      <StatusBadge tone="default" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
        Confirmed
      </StatusBadge>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Level tiers (Level 1-5) with leading icons, compact layout (badge height h-7, text-xs), icon-paired badge. Neutral Status Label.',
      },
    },
  },
};

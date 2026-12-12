import type { Meta, StoryObj } from '@storybook/react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ADV_EXTREME_LABEL, ADV_LONG_LABEL } from '@/stories/adversarialContent';
import { Rocket } from 'lucide-react';

const meta: Meta<typeof ActionButton> = {
  title: '00-Elemental-UI/ActionButton',
  component: ActionButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**ActionButton**: Elemental button solving core action/interaction problems. Wraps the shadcn/ui Button variant/size API and enforces a 44px minimum touch hit target via `min-h-[44px]`. Covers default/primary, secondary, destructive, outline, ghost, icon-only, disabled, and short/long label states on the 390x844 iOS portrait canvas.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ActionButton>;

export const _01_DefaultPrimary: Story = {
  name: '01_DefaultPrimary',
  args: {
    children: 'Primary Action',
    variant: 'default',
  },
  parameters: {
    docs: {
      description: {
        story:
          '**ActionButton** default (primary) state: single 44x44 touch hit target, rounded-md shape, primary background. Neutral sample label `Primary Action` per Section 1 rules.',
      },
    },
  },
};

export const _02_States: Story = {
  name: '02_ButtonStates',
  render: () => (
    <div className="flex flex-col gap-3 p-4">
      <ActionButton variant="default">Primary Action</ActionButton>
      <ActionButton variant="secondary">Secondary Action</ActionButton>
      <ActionButton variant="destructive">Destructive Action</ActionButton>
      <ActionButton variant="outline">Outline Action</ActionButton>
      <ActionButton variant="ghost">Ghost Action</ActionButton>
      <ActionButton variant="secondary" disabled>
        Disabled Action
      </ActionButton>
      <ActionButton variant="default" size="sm" className="min-h-[44px]">
        Short Label Action
      </ActionButton>
      <ActionButton variant="default" size="lg" className="min-h-[44px]">
        Long Label Action
      </ActionButton>
    </div>
  ),
};

export const _03_IconOnly: Story = {
  name: '03_IconOnly',
  render: () => (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-2">
        <ActionButton
          variant="outline"
          size="icon"
          className="min-h-[44px] min-w-[44px]"
          aria-label="Settings"
        >
          <span aria-hidden="true">S</span>
        </ActionButton>
        <ActionButton
          variant="destructive"
          size="icon"
          className="min-h-[44px] min-w-[44px]"
          aria-label="Delete"
        >
          <span aria-hidden="true">D</span>
        </ActionButton>
      </div>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          '**ActionButton** icon-only state: 44x44 square touch target using shadcn Button size `icon` plus explicit `min-h-[44px] min-w-[44px]`. Neutral labels only.',
      },
    },
  },
};

export const _04_AdversarialContent: Story = {
  name: '04_AdversarialContent',
  render: () => (
    <div className="flex flex-col gap-3 p-4">
      <ActionButton>{ADV_LONG_LABEL}</ActionButton>
      <ActionButton variant="secondary">
        <Rocket aria-hidden="true" className="h-4 w-4" />
        {ADV_LONG_LABEL}
      </ActionButton>
      <div className="w-56">
        <ActionButton variant="outline" className="w-full">
          {ADV_EXTREME_LABEL}
        </ActionButton>
      </div>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): longest realistic label, icon-plus-long-text, and the deliberately extreme label in a narrow 224px slot. The 44px floor holds and the label wraps/truncates inside the button — it never widens the button past its slot. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};

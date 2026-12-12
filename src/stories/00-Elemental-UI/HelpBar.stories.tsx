import type { Meta, StoryObj } from '@storybook/react';
import { HelpBar } from '@/components/elements/HelpBar';
import { ADV_MULTILINE_ERROR, ADV_NEWLINE_MESSAGE } from '@/stories/adversarialContent';
import { noop } from '@/lib/noop';

const meta: Meta<typeof HelpBar> = {
  title: '00-Elemental-UI/HelpBar',
  component: HelpBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**HelpBar**: Elemental strip for a dismissible high-priority notice (expired contract or probe report), shown immediately above the action dock.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof HelpBar>;

export const ContractExpiredAlert: Story = {
  name: 'Alert (dismissible warning)',
  args: {
    alert: {
      message:
        'Amara Okafor (Sol → Kepler). Deposit forfeited: -48 CR. Contract value: 480 CR. 0 / 4 slots active.',
      moreCount: 1,
      onDismiss: () => {},
    },
  },
};

export const ProbeReport: Story = {
  name: 'Probe report (dismissible X, 44×44)',
  args: {
    alert: {
      variant: 'probe',
      message: 'Survey Probe (NE) lost contact at Kepler after mapping 4 systems.',
      onDismiss: () => {},
    },
  },
};

export const AdversarialContent: Story = {
  name: 'AdversarialContent',
  render: () => (
    <div className="flex flex-col gap-3">
      <HelpBar alert={{ message: ADV_MULTILINE_ERROR, moreCount: 12, onDismiss: noop }} />
      <HelpBar alert={{ variant: 'probe', message: ADV_NEWLINE_MESSAGE, onDismiss: noop }} />
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): a long multiline error with 12 more notices queued, plus an explicit-newline probe report. Both wrap inside their bar and stay clear of the 44px dismiss target. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};

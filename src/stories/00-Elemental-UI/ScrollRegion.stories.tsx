import type { Meta, StoryObj } from '@storybook/react';
import { ScrollRegion } from '@/components/ui/ScrollRegion';
import { ADV_EMPTY_LABEL, ADV_FULL_LIST } from '@/stories/adversarialContent';

const meta: Meta<typeof ScrollRegion> = {
  title: '00-Elemental-UI/ScrollRegion',
  component: ScrollRegion,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**ScrollRegion**: a keyboard-focusable scroll pane (axe scrollable-region-focusable) with a visible focus ring. The caller names it and supplies the layout classes.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ScrollRegion>;

export const _01_Focusable: Story = {
  name: '01_Focusable',
  render: () => (
    <div className="p-4">
      <ScrollRegion aria-label="Example list" className="h-40 overflow-y-auto rounded-lg border">
        {Array.from({ length: 20 }, (_, i) => (
          <p key={i} className="px-3 py-1 text-sm">
            Row {i + 1}
          </p>
        ))}
      </ScrollRegion>
      <ScrollRegion
        aria-label="Adversarial empty stops"
        className="mt-4 flex h-24 items-center justify-center overflow-y-auto rounded-lg border"
      >
        <p className="px-3 py-1 text-center text-sm text-muted-foreground">{ADV_EMPTY_LABEL}</p>
      </ScrollRegion>
    </div>
  ),
};

export const _02_AdversarialContent: Story = {
  name: '02_AdversarialContent',
  render: () => (
    <div className="p-4">
      <ScrollRegion
        aria-label="Adversarial stops"
        className="h-40 overflow-y-auto rounded-lg border"
      >
        {ADV_FULL_LIST.map((label) => (
          <p key={label} className="px-3 py-1 text-sm">
            {label}
          </p>
        ))}
      </ScrollRegion>
    </div>
  ),
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): fully populated region of twelve long stop labels inside a bounded 160px pane, plus the empty counterpart. Rows scroll internally; the pane itself never grows past its bound. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};

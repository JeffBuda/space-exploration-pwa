import type { Meta, StoryObj } from '@storybook/react';
import { ScrollableList } from '@/components/ui/ScrollableList';
import { ADV_FULL_LIST } from '@/stories/adversarialContent';

const meta: Meta<typeof ScrollableList> = {
  title: '00-Elemental-UI/ScrollableList',
  component: ScrollableList,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**ScrollableList**: Reusable scrollable-list primitive. Always renders a visible scrollbar track so users can tell the region is scrollable before it overflows. Supports vertical (`overflow-y-scroll`, default) and horizontal (`overflow-x-scroll`) orientations with an optional `maxHeight`.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ScrollableList>;

export const Default: Story = {
  name: 'Default',
  args: {
    maxHeight: 'max-h-48',
    children: (
      <>
        {Array.from({ length: 12 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs"
          >
            <span className="font-semibold text-foreground">Stop {i + 1}</span>
            <span className="font-mono text-muted-foreground">4.2 LY · 5 EN · 4m</span>
          </div>
        ))}
      </>
    ),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Vertical list (12 stops) with a visible scrollbar track. The list scrolls within its bounded region without pushing surrounding content.',
      },
    },
  },
};

export const Horizontal: Story = {
  name: 'Horizontal',
  args: {
    maxHeight: 'max-h-16',
    horizontal: true,
    children: (
      <>
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="shrink-0 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs whitespace-nowrap"
          >
            Item {i + 1}
          </div>
        ))}
      </>
    ),
  },
  parameters: {
    docs: {
      description: {
        story: 'Horizontal list (8 items) scrolling left-to-right within its bounded region.',
      },
    },
  },
};

export const NoMaxHeight: Story = {
  name: 'No Max Height',
  args: {
    children: (
      <>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            Item {i + 1}
          </div>
        ))}
      </>
    ),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Short list (5 items) without a max-height bound — no scrollbar needed as content fits.',
      },
    },
  },
};

export const AdversarialContent: Story = {
  name: 'AdversarialContent',
  args: {
    maxHeight: 'max-h-48',
    children: (
      <>
        {ADV_FULL_LIST.map((label) => (
          <div
            key={label}
            className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs"
          >
            <span className="min-w-0 truncate font-semibold text-foreground">{label}</span>
            <span className="font-mono text-muted-foreground">987654321 CR</span>
          </div>
        ))}
      </>
    ),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): a fully populated list of twelve long labels with nine-digit values in a bounded region. Labels truncate inside their row and values stay inside the card; the list scrolls internally. Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};

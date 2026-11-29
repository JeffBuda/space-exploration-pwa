import type { Meta, StoryObj } from '@storybook/react';
import { ScrollableList } from '@/components/ui/ScrollableList';

const meta: Meta<typeof ScrollableList> = {
  title: '02-Core-Shell-And-Map/ScrollableList',
  component: ScrollableList,
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof ScrollableList>;

export const Default: Story = {
  args: {
    maxHeight: 'max-h-48',
    children: (
      <>
        {[...Array(12)].map((_, i) => (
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
};

export const Horizontal: Story = {
  args: {
    maxHeight: 'max-h-16',
    horizontal: true,
    children: (
      <>
        {[...Array(8)].map((_, i) => (
          <div
            key={i}
            className="flex-shrink-0 whitespace-nowrap rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs"
          >
            Item {i + 1}
          </div>
        ))}
      </>
    ),
  },
};

export const NoMaxHeight: Story = {
  args: {
    children: (
      <>
        {[...Array(5)].map((_, i) => (
          <div key={i} className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            Item {i + 1}
          </div>
        ))}
      </>
    ),
  },
};

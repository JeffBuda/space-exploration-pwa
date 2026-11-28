import type { Meta, StoryObj } from '@storybook/react';
import { ElementalDrawer } from '@/components/elements/Drawer';

const meta: Meta<typeof ElementalDrawer> = {
  title: '00-Elemental-UI/Drawer',
  component: ElementalDrawer,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**Drawer**: Elemental bottom sheet (shadcn/ui Drawer backed by Vaul). Snap-point transitions at 0.2, 0.5, 0.85. Long scrollable list inside overscroll-contain without sheet drag conflict. Drag handle, backdrop/close dismissal, bottom safe-area padding (--sab). Neutral Item 01-05 labels per Section 1.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ElementalDrawer>;

export const _01_SnapPoints: Story = {
  name: '01_SnapPoints',
  args: {
    snapPoints: [0.2, 0.5, 0.85],
    activeSnapPoint: 0.2,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Snap-point transitions at 20%, 50%, 85% of viewport height. Drag handle visible, overscroll-contain body.',
      },
    },
  },
};

export const _02_LongScrollableList: Story = {
  name: '02_LongScrollableList',
  args: {
    snapPoints: [0.2, 0.5, 0.85],
    activeSnapPoint: 0.5,
    items: Array.from({ length: 25 }, (_, i) => ({
      label: `Item ${String(i + 1).padStart(2, '0')}`,
    })),
  },
  parameters: {
    docs: {
      description: {
        story:
          'Long scrollable list (25 items) inside overscroll-contain. Sheet opens at 50% snap point so the scrollable list is clearly visible. Inner scroll does not conflict with sheet drag gesture.',
      },
    },
  },
};

export const _03_BackdropDismissal: Story = {
  name: '03_BackdropDismissal',
  args: {
    snapPoints: [0.2, 0.5, 0.85],
  },
  parameters: {
    docs: {
      description: {
        story:
          'Backdrop click and drag-to-dismiss both close the drawer. Close button in footer also works.',
      },
    },
  },
};

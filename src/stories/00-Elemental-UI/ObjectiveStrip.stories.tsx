import type { Meta, StoryObj } from '@storybook/react';
import { ObjectiveStrip } from '@/components/elements/ObjectiveStrip';
import { noop } from '@/lib/noop';

const meta: Meta<typeof ObjectiveStrip> = {
  title: '00-Elemental-UI/ObjectiveStrip',
  component: ObjectiveStrip,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**ObjectiveStrip**: one line naming the single most useful next step. A button when the step has somewhere to go (open Missions, select a body, plot a route); a plain note otherwise. It never starts a warp.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ObjectiveStrip>;

export const Tappable: Story = {
  args: { title: 'Scan Cantor b', detail: 'New: Fe, Ni', onPress: noop },
};

export const NoteOnly: Story = {
  args: { title: 'Arriving at Kepler', detail: '1m 12s left' },
};

export const LongTextTruncates: Story = {
  args: {
    title: 'Travel to Alpha Centauri Proxima Station',
    detail: 'New: Fe, Ni, Au, Pt, Ir · 100 EN',
    onPress: noop,
  },
};

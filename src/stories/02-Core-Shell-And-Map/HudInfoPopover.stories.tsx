import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { HudInfoPopover } from '@/components/game/HudInfoPopover';
import { HUD_INFO } from '@/lib/hudInfo';

function HudInfoPopoverDemo() {
  const [open, setOpen] = useState(true);
  return (
    <div className="flex flex-col items-start gap-4 p-4">
      <button
        type="button"
        className="rounded-md border border-border px-3 py-1 text-sm"
        onClick={() => setOpen(true)}
      >
        Show Energy popover
      </button>
      <HudInfoPopover
        info={open ? { ...HUD_INFO.energy, value: '58/100 EN · 42m to full' } : null}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

const meta: Meta<typeof HudInfoPopover> = {
  title: '02-Core-Shell-And-Map/HudInfoPopover',
  component: HudInfoPopoverDemo,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**HudInfoPopover**: the popover behind every tappable Top HUD pill. Shows the live value, what the value means, and why it matters for the next decision. Opened by tapping (or Enter/Space on) a HUD pill; desktop hover tooltips remain as the shortcut hint.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof HudInfoPopoverDemo>;

export const Energy: Story = {};

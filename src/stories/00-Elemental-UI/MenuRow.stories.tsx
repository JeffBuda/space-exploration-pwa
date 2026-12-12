import type { Meta, StoryObj } from '@storybook/react';
import { Code, Gamepad2 } from 'lucide-react';
import { MenuRow } from '@/components/elements/MenuRow';
import { StatusBadge } from '@/components/elements/StatusBadge';

const meta: Meta<typeof MenuRow> = {
  title: '00-Elemental-UI/MenuRow',
  component: MenuRow,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone14' },
    docs: {
      description: {
        component:
          '**MenuRow**: iOS-Settings-style list row — tinted icon tile, title, subtitle, trailing slot, disclosure chevron. Whole-row tap target, at least 44px tall (52px with a subtitle). Title carries `data-ux-critical` for the layout audit.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof MenuRow>;

export const _01_Default: Story = {
  name: '01_Default',
  render: () => (
    <div className="space-y-4 p-4">
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-muted/30">
        <MenuRow
          icon={<Gamepad2 />}
          title="Game"
          subtitle="Save data, guides and a fresh start"
          onClick={() => {}}
        />
        <MenuRow
          icon={<Code />}
          title="Developer"
          subtitle="Session toggles, ship values and minigame tuning"
          onClick={() => {}}
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-muted/30">
        <MenuRow
          title="Mining Probe Lander"
          subtitle="3 parameters"
          trailing={
            <StatusBadge tone="caution" compact>
              Tuned
            </StatusBadge>
          }
          expanded={false}
          ariaControls="story-params"
          ariaLabel="Expand Mining Probe Lander tuning"
          onClick={() => {}}
        />
      </div>
    </div>
  ),
};

export const _02_LongContentStress: Story = {
  name: '02_LongContentStress',
  render: () => (
    <div className="space-y-4 p-4">
      <div className="overflow-hidden rounded-xl border border-border bg-muted/30">
        <MenuRow
          icon={<Gamepad2 />}
          title="A very long panel title that must truncate gracefully on a phone"
          subtitle="A long subtitle describing every tool in this panel in considerable detail"
          ariaLabel="A very long panel title that must truncate gracefully on a phone. A long subtitle describing every tool"
          onClick={() => {}}
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-muted/30">
        <MenuRow title="Game" onClick={() => {}} disabled />
      </div>
    </div>
  ),
};

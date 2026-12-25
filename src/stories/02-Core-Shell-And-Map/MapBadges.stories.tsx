import type { Meta, StoryObj } from '@storybook/react';
import { MapBadgeKey } from '@/components/map/MapBadgeKey';
import { MapBadgeLines } from '@/components/map/MapBadgeLines';
import { StarNodeBadges } from '@/components/map/StarNodeBadges';
import { MAP_BADGE_ORDER, type MapBadge, type MapBadgeTone } from '@/lib/mapBadges';

const badge = (kind: MapBadge['kind'], tone: MapBadgeTone, count = 1): MapBadge => ({
  kind,
  tone,
  count,
  summary: `${String(count)} ${kind}`,
  lines: [`Example ${kind} line`],
});

function StarWithBadges({ badges }: { badges: readonly MapBadge[] }) {
  return (
    <svg width="320" height="120" viewBox="-160 -80 320 120" className="bg-background">
      <circle r="10" fill="hsl(var(--color-success))" />
      <StarNodeBadges badges={badges} />
    </svg>
  );
}

const meta: Meta<typeof StarWithBadges> = {
  title: '02-Core-Shell-And-Map/MapBadges',
  component: StarWithBadges,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'What a star carries, drawn above it: a delivery due, a mining colony, a hacked bot, a freighter to breach. Shape names the kind; the ring says how pressing it is without colour alone (solid routine, dashed needs attention, filled a fault or an expiry); a count shows beside a chip that stands for several items. The chips are decorative: the same facts are in the star’s accessible name, its telemetry lines and the key.',
      },
    },
  },
  args: { badges: MAP_BADGE_ORDER.map((kind) => badge(kind, 'success')) },
};

export default meta;
type Story = StoryObj<typeof StarWithBadges>;

export const _01_EveryKind: Story = { name: '01_EveryKind' };

export const _02_Tones: Story = {
  name: '02_Tones',
  args: {
    badges: [
      badge('delivery', 'info'),
      badge('colony', 'success'),
      badge('bot', 'warning'),
      badge('freighter', 'danger'),
    ],
  },
};

export const _03_Counts: Story = {
  name: '03_Counts',
  args: { badges: [badge('delivery', 'warning', 3), badge('bot', 'success', 12)] },
};

export const _04_Key: Story = {
  name: '04_Key',
  render: () => <MapBadgeKey kinds={MAP_BADGE_ORDER} />,
};

export const _05_TelemetryLines: Story = {
  name: '05_TelemetryLines',
  render: () => (
    <MapBadgeLines
      badges={[
        {
          kind: 'delivery',
          tone: 'warning',
          count: 2,
          summary: '2 deliveries due',
          lines: ['Deliver Ada Okafor · 6m 40s left', 'Deliver 12 Fe · no deadline'],
        },
        {
          kind: 'bot',
          tone: 'danger',
          count: 1,
          summary: '1 hacked bot',
          lines: ['Freighter Bot · stopped on a fault · docked · empty hold'],
        },
      ]}
    />
  ),
};

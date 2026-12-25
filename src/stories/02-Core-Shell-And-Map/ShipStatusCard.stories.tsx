import type { Meta, StoryObj } from '@storybook/react';
import { ShipStatusCard } from '@/components/map/ShipStatusCard';

const CHART_NOTE = 'Click any known star to chart a course, whatever the ship is doing.';

const meta: Meta<typeof ShipStatusCard> = {
  title: '02-Core-Shell-And-Map/ShipStatusCard',
  component: ShipStatusCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The map’s answer to “where is my ship and what can it do from here?”: the game state in plain words, the commands on offer, the ones that wait until the ship is somewhere else, and what charting a course does. Information only: the screen’s one call to action lives in the dock. Collapses to the state and place (a phone opens it collapsed), and explains the badges on the map when there are any.',
      },
    },
  },
  args: {
    label: 'In star system',
    tone: 'neutral',
    place: 'Drake · scanned',
    canDo: ['Back to Spaceport', 'Launch probe', 'Go to a body'],
    notFromHere: ['Trade and Jobs: dock at the Spaceport', 'Mine: land on a body'],
    chartNote: CHART_NOTE,
  },
};

export default meta;
type Story = StoryObj<typeof ShipStatusCard>;

export const _01_InStarSystem: Story = { name: '01_InStarSystem' };

export const _02_Docked: Story = {
  name: '02_Docked',
  args: {
    label: 'Docked',
    place: 'Drake Spaceport',
    canDo: ['Trade', 'Jobs', 'Bank', 'Launch'],
    notFromHere: ['Mine: land on a body'],
    chartNote: 'Click any known star to chart a course. Begin Transit undocks for you.',
  },
};

export const _03_LandedMining: Story = {
  name: '03_LandedMining',
  args: {
    label: 'Landed · mining',
    tone: 'caution',
    place: 'Drake b · Fe',
    canDo: ['Mine', 'Take off'],
    notFromHere: ['Trade: dock at a Spaceport'],
  },
};

export const _04_Ambushed: Story = {
  name: '04_Ambushed',
  args: {
    label: 'Ambushed',
    tone: 'danger',
    place: 'Pirates cleared your hold',
    canDo: ['Continue'],
    notFromHere: [],
  },
};

export const _05_CollapsedOnAPhone: Story = {
  name: '05_CollapsedOnAPhone',
  args: { defaultOpen: false },
  parameters: { viewport: { defaultViewport: 'iphone15' } },
};

export const _06_WithBadgeKey: Story = {
  name: '06_WithBadgeKey',
  args: { badgeKinds: ['delivery', 'colony', 'bot', 'freighter'] },
};

import type { Meta, StoryObj } from '@storybook/react';
import { Screen } from '@/components/layout/Screen';
import { TransitMap } from '@/components/map/TransitMap';
import { StarTravelActionDock, StarTravelScreen } from '@/components/screens/StarTravelScreen';
import { noop } from '@/lib/noop';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';

const node = (id: string, name: string, x: number, y: number, over: Partial<StarNode> = {}) => ({
  id,
  name,
  x,
  y,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe' as const,
  bodyCount: 3,
  resourceHints: [],
  ...over,
});

const NODES: Record<string, StarNode> = {
  sol: node('sol', 'Sol', 0, 0, { hasSpaceport: true }),
  proxima: node('proxima', 'Proxima', 8, -4, { hasSpaceport: true }),
  rigel: node('rigel', 'Rigel', -7, -6, { safety: 'Unsafe' }),
  vega: node('vega', 'Vega', 5, 9),
};

const edge = (a: string, b: string, distanceLY: number): RouteEdge => ({
  id: `${a}-${b}`,
  sourceId: a,
  targetId: b,
  distanceLY,
  hasPirates: false,
});

const EDGES = [edge('sol', 'proxima', 9), edge('sol', 'rigel', 9), edge('sol', 'vega', 10)];

function TravelDemo() {
  return (
    <Screen
      hudTitle="Traveling Sol → Proxima"
      systemName="Sol"
      credits={12480}
      energy={86}
      tabs={['nav', 'cargo', 'chat', 'log', 'game']}
      actionDock={<StarTravelActionDock onTimeSkip={noop} />}
    >
      <StarTravelScreen
        fromName="Sol"
        toName="Proxima"
        energyCost={7}
        legsRemaining={1}
        arrivesIn="2:57"
        arrivalClock="7:42 PM"
        progress={62}
        waitCards={[
          { id: 'job', title: 'Deliver: Amara Okafor', detail: 'Pays 480 CR on arrival' },
          { id: 'system', title: 'Proxima Details', detail: '3 planets', chips: ['Iron', 'Neon'] },
        ]}
        map={
          <TransitMap
            nodes={NODES}
            edges={EDGES}
            currentLocationId="sol"
            routeAnchorId="proxima"
            activeRoute={[]}
            activeTransit={{ fromNodeId: 'sol', toNodeId: 'proxima', progressRatio: 0.62 }}
          />
        }
      />
    </Screen>
  );
}

const meta: Meta<typeof TravelDemo> = {
  title: '01-Screens/Star Travel Map',
  component: TravelDemo,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof TravelDemo>;

export const Phone: Story = {
  name: 'Phone · live map above the countdown',
  parameters: { viewport: { defaultViewport: 'iphone15' } },
};

export const Desktop1440x900: Story = {
  name: '1440×900 · map, countdown and side pane',
  parameters: { viewport: { defaultViewport: 'desktop1440' } },
};

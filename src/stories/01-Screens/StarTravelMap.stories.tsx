import type { Meta, StoryObj } from '@storybook/react';
import { Screen } from '@/components/layout/Screen';
import { StarTravelActionDock, StarTravelScreen } from '@/components/screens/StarTravelScreen';
import { noop } from '@/lib/noop';
import { DemoMapStage } from './mapStageFixture';
import { STAGE_COURSE, STAGE_ROUTE_SHEET } from './mapStageData';

function TravelDemo() {
  return (
    <Screen
      hudTitle="Traveling Sol → Proxima"
      systemName="Sol"
      credits={12480}
      energy={86}
      tabs={['cargo', 'chat', 'log', 'game']}
      actionDock={<StarTravelActionDock onTimeSkip={noop} />}
    >
      <DemoMapStage
        routeAnchorId="proxima"
        activeRoute={['rigel']}
        routeSheet={{ ...STAGE_ROUTE_SHEET, destination: 'Rigel', warpAvailable: false }}
        summary={STAGE_COURSE}
        activeTransit={{ fromNodeId: 'sol', toNodeId: 'proxima', progressRatio: 0.62 }}
        nodePeek={{ isCurrentSystemScanned: true, currentEnergy: 86 }}
        canvasOverlay={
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
              {
                id: 'system',
                title: 'Proxima Details',
                detail: '3 planets',
                chips: ['Iron', 'Neon'],
              },
            ]}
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
  name: 'Phone · live map under the countdown',
  parameters: { viewport: { defaultViewport: 'iphone15' } },
};

export const Desktop1440x900: Story = {
  name: '1440×900 · map, countdown and side pane',
  parameters: { viewport: { defaultViewport: 'desktop1440' } },
};

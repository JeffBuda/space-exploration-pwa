import type { Meta, StoryObj } from '@storybook/react';
import { PhaseSheet } from '@/components/layout/PhaseSheet';
import { OrbitingActionDock, OrbitingScreen } from '@/components/screens/OrbitingScreen';
import type { OrbitingColonyControls } from '@/components/screens/OrbitingColony';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { noop } from '@/lib/noop';
import { establishingView } from '@/test/colonyView';
import { DemoMapStage } from './mapStageFixture';

const visualSpec = getBodyVisualSpec('storybook-sector-13', { id: 'leavitt-b', kind: 'planet' });
const elements = ['Fe', 'O', 'Si']
  .map((symbol) => ELEMENTS.find((el) => el.symbol === symbol))
  .filter((el): el is PeriodicElement => el !== undefined);

const baseControls: OrbitingColonyControls = {
  criteria: [],
  status: { kind: 'none' },
  guideTiers: [
    { tier: 1, buildSeconds: 600, hourlyPayoutCr: 15 },
    { tier: 2, buildSeconds: 1200, hourlyPayoutCr: 30 },
    { tier: 3, buildSeconds: 2400, hourlyPayoutCr: 45 },
  ],
  onEstablish: noop,
  onFinish: noop,
  onRemove: noop,
};

interface OrbitSheetDemoProps {
  controls?: Partial<OrbitingColonyControls>;
  scanned?: boolean;
  /** Pixel height of the phone frame, to check the sheet on a short phone. */
  frameHeight?: number;
}

function OrbitSheetDemo({ controls, scanned = true, frameHeight = 760 }: OrbitSheetDemoProps) {
  const colony = { ...baseControls, ...controls };
  const building = colony.status.kind === 'establishing';
  return (
    <div className="w-full bg-background" style={{ height: frameHeight }}>
      <DemoMapStage>
        <PhaseSheet
          title="Orbiting Leavitt b"
          caption="Leavitt"
          size="tall"
          dock={
            <OrbitingActionDock
              isScanned={scanned}
              bodyName="Leavitt b"
              onScanBody={noop}
              onApproachLanding={noop}
              onBackToSystem={noop}
              onAccelerateColonyBuild={building ? noop : undefined}
            />
          }
        >
          <OrbitingScreen
            bodyName="Leavitt b"
            moonCount={2}
            isScanned={scanned}
            minableElements={scanned ? elements : []}
            visualSpec={visualSpec}
            colony={colony}
          />
        </PhaseSheet>
      </DemoMapStage>
    </div>
  );
}

const meta: Meta<typeof OrbitSheetDemo> = {
  title: '01-Screens/OrbitingSheet',
  component: OrbitSheetDemo,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'The orbit sheet as a phone shows it: a `tall` PhaseSheet holding a hero banner, one colony card and, in the dock, exactly one primary button. The body fits without scrolling on a 393x852 phone in every state, so the colony controls are never below the fold.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof OrbitSheetDemo>;

export const OfferColony: Story = {};

export const BuildingFirstTier: Story = {
  args: {
    controls: { status: establishingView({ progressPct: 3, secondsToNext: 581 }) },
  },
};

export const BuildFinishReady: Story = {
  args: {
    controls: {
      status: establishingView({
        tier: 3,
        progressPct: 60,
        secondsToNext: 1680,
        finishable: true,
        hourlyPayoutCr: 48,
        nextTier: 4,
        nextHourlyPayoutCr: 64,
      }),
    },
  },
};

export const ColonyActive: Story = {
  args: {
    controls: {
      status: {
        kind: 'active',
        profitSharePct: 5,
        totalProfitCr: 1234,
        hourlyPayoutCr: 70,
        ageSeconds: 7200,
      },
    },
  },
};

export const UnscannedBuilding: Story = {
  args: {
    scanned: false,
    controls: { status: establishingView({ progressPct: 3, secondsToNext: 581 }) },
  },
};

export const ShortPhone: Story = {
  name: 'Building on a short phone (360x640)',
  args: {
    frameHeight: 560,
    controls: { status: establishingView({ progressPct: 3, secondsToNext: 581 }) },
  },
  parameters: { viewport: { defaultViewport: 'mobile1' } },
};

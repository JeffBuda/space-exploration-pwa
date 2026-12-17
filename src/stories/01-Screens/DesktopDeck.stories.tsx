import type { Meta, StoryObj } from '@storybook/react';
import { Screen } from '@/components/layout/Screen';
import { StarSystemScreen } from '@/components/screens/StarSystemScreen';
import { StarSystemActionDock } from '@/components/screens/StarSystemActionDock';
import { DESKTOP_PREFS_STORAGE_KEY, type DesktopPrefs } from '@/lib/desktopPrefs';

const ROUTE = {
  legs: [
    {
      legIndex: 0,
      fromNodeId: 'sol',
      toNodeId: 'proxima',
      toNodeName: 'Proxima Centauri',
      distanceLY: 4.2,
      energyCost: 42,
      durationSeconds: 126,
    },
  ],
  totalDistanceLY: 4.2,
  totalEnergyCost: 42,
  totalDurationSeconds: 126,
  canAfford: true,
  energyShortfall: 0,
};

/** Seeds the persisted desktop preferences so each story starts from a known layout. */
function seedPrefs(prefs: DesktopPrefs): void {
  try {
    window.localStorage.setItem(DESKTOP_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage unavailable: the story falls back to the default layout.
  }
}

function DeckDemo({ prefs }: { prefs: DesktopPrefs }) {
  seedPrefs(prefs);
  return (
    <Screen
      hudTitle="Star System Hub"
      systemName="Sol"
      credits={12480}
      energy={86}
      tabs={['nav', 'cargo', 'chat', 'log', 'game', 'debug']}
      nextStrip={{ title: 'Scan Cantor b', detail: 'New: Fe, Ni' }}
      actionDock={
        <StarSystemActionDock
          hasSpaceport={true}
          onOpenSpaceport={() => {}}
          onContinueRoute={() => {}}
          routeSummary={ROUTE}
        />
      }
      drawerData={{ currentLocationId: 'sol', activeRoute: [] }}
    >
      <StarSystemScreen
        systemName="Sol"
        hasSpaceport={true}
        routeSummary={ROUTE}
        onSelectBody={() => {}}
        onOpenSpaceport={() => {}}
      />
    </Screen>
  );
}

const meta: Meta<typeof DeckDemo> = {
  title: '01-Screens/Desktop Deck',
  component: DeckDemo,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof DeckDemo>;

const COMPACT: DesktopPrefs = {
  splitPercent: 76,
  density: 'compact',
  drawerHeightPx: 520,
  starbotHeightPx: 480,
};

export const Desktop1440x900: Story = {
  name: '1440×900 · compact',
  args: { prefs: COMPACT },
  parameters: { viewport: { defaultViewport: 'desktop1440' } },
};

export const Desktop1280x800: Story = {
  name: '1280×800 · compact',
  args: { prefs: COMPACT },
  parameters: { viewport: { defaultViewport: 'desktop1280' } },
};

export const Desktop1440x900Dense: Story = {
  name: '1440×900 · dense, wide side pane',
  args: {
    prefs: { splitPercent: 68, density: 'dense', drawerHeightPx: 300, starbotHeightPx: 360 },
  },
  parameters: { viewport: { defaultViewport: 'desktop1440' } },
};

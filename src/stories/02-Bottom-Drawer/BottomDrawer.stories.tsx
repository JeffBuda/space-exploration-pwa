import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { StatusBar } from '@/components/layout/StatusBar';
import {
  BottomDrawer,
  type BottomDrawerTab,
  type BottomDrawerTabData,
  type DrawerState,
} from '@/components/layout/BottomDrawer';

const MOCK_LOG_ENTRIES = [
  {
    timestamp: Date.now() - 3000,
    phase: 'Orbit → Descent',
    message: 'Began descent to Mars',
    category: 'exploration' as const,
  },
  {
    timestamp: Date.now() - 2000,
    phase: 'Descent → Mining',
    message: 'Landed on Mars',
    category: 'exploration' as const,
  },
  {
    timestamp: Date.now() - 1000,
    phase: 'Mining',
    message: 'Mined 1 Iron (Fe) on Mars',
    category: 'mining' as const,
  },
];

const MOCK_NAV_DATA: BottomDrawerTabData = {
  nodes: {
    sol: {
      id: 'sol',
      name: 'Sol',
      x: 195,
      y: 422,
      isDiscovered: true,
      hasSpaceport: true,
      isFrontier: false,
      safety: 'Safe',
      bodyCount: 6,
      resourceHints: ['H', 'He', 'C', 'N', 'O'],
    },
  },
  edges: [],
  currentLocationId: 'sol',
  activeRoute: [],
};

const meta: Meta<typeof BottomDrawer> = {
  title: '02-Bottom-Drawer/BottomDrawer',
  component: BottomDrawer,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: {
      defaultViewport: 'iphone15',
    },
  },
};

export default meta;
type Story = StoryObj<typeof BottomDrawer>;

function header() {
  return (
    <StatusBar
      systemName="Sol"
      credits={100}
      energy={100}
      maxEnergy={100}
      regenLabel="+1.0 Energy/min"
    />
  );
}

/**
 * Story shell that mirrors `Screen`: a status bar, a scrollable middle
 * viewport, and the drawer docked at the bottom.
 */
function DrawerStory({
  children,
  drawerState,
}: {
  children: React.ReactNode;
  drawerState?: DrawerState;
}) {
  return (
    <div className="mx-auto flex h-dvh w-full max-w-[430px] flex-col border border-border bg-background pb-(--sab)">
      {header()}
      <main
        className={
          drawerState === 'collapsed'
            ? 'flex-1 space-y-4 overflow-y-auto overscroll-contain p-4'
            : 'h-[35%] space-y-4 overflow-y-auto overscroll-contain p-4'
        }
      >
        {children}
      </main>
    </div>
  );
}

// ── 01 Collapsed dock ───────────────────────────────────────────────────

export const Collapsed: Story = {
  name: 'Collapsed',
  args: {
    defaultState: 'collapsed',
    defaultTab: 'cargo',
    drawerData: {
      cargoHold: [
        { symbol: 'Fe', quantity: 12 },
        { symbol: 'Au', quantity: 3 },
      ],
    },
  },
  render: (args) => (
    <DrawerStory drawerState="collapsed">
      <p className="text-[10px] text-muted-foreground">
        Middle viewport content stays visible and interactive behind the dock.
      </p>
      <BottomDrawer {...args} />
    </DrawerStory>
  ),
};

// ── 02 Expanded (Cargo / StarBot / Goals / Log / Debug) ────────────────

export const ExpandedCargo: Story = {
  name: 'Expanded: Cargo',
  args: {
    defaultState: 'expanded',
    defaultTab: 'cargo',
    drawerData: {
      cargoHold: [
        { symbol: 'Fe', quantity: 12 },
        { symbol: 'Au', quantity: 3 },
      ],
    },
  },
  render: (args) => (
    <DrawerStory drawerState="expanded">
      <p className="text-[10px] text-muted-foreground">
        Drawer expanded to ~55% height; middle viewport stays visible above.
      </p>
      <BottomDrawer {...args} />
    </DrawerStory>
  ),
};

export const ExpandedCoPilot: Story = {
  name: 'Expanded: StarBot',
  args: {
    defaultState: 'expanded',
    defaultTab: 'chat',
  },
  render: (args) => (
    <DrawerStory drawerState="expanded">
      <BottomDrawer {...args} />
    </DrawerStory>
  ),
};

export const ExpandedLog: Story = {
  name: 'Expanded: Log',
  args: {
    defaultState: 'expanded',
    defaultTab: 'log',
    drawerData: { logEntries: MOCK_LOG_ENTRIES },
  },
  render: (args) => (
    <DrawerStory drawerState="expanded">
      <BottomDrawer {...args} />
    </DrawerStory>
  ),
};

export const ExpandedLogFinancial: Story = {
  name: 'Expanded: Log (Financial)',
  args: {
    defaultState: 'expanded',
    defaultTab: 'log',
    drawerData: {
      logEntries: MOCK_LOG_ENTRIES,
      financialLedger: [
        {
          id: 'MAINTENANCE_BILL-0-3600',
          timestampElapsedSeconds: 3600,
          kind: 'MAINTENANCE_BILL',
          deltaCredits: -5,
          balanceAfter: 95,
          systemId: 'sol',
          description: 'Hourly maintenance at Sol (-5 CR)',
        },
        {
          id: 'MARKET_SELL-1-3700',
          timestampElapsedSeconds: 3700,
          kind: 'MARKET_SELL',
          deltaCredits: 42,
          balanceAfter: 137,
          systemId: 'sol',
          description: 'Sold 2 × Fe (+42 CR)',
        },
      ],
      financialAlerts: [
        {
          id: 'LOW_BALANCE-3800',
          kind: 'LOW_BALANCE',
          message: 'Low balance: 8 CR — less than two hourly maintenance bills in hand.',
          triggeredAtElapsedSeconds: 3800,
        },
      ],
    },
  },
  render: (args) => (
    <DrawerStory drawerState="expanded">
      <BottomDrawer {...args} />
    </DrawerStory>
  ),
};

export const ExpandedDebug: Story = {
  name: 'Expanded: Debug',
  args: {
    defaultState: 'expanded',
    defaultTab: 'debug',
  },
  render: (args) => (
    <DrawerStory drawerState="expanded">
      <BottomDrawer {...args} />
    </DrawerStory>
  ),
};

// ── 03 Fullscreen (Nav) ─────────────────────────────────────────────────

export const FullscreenNav: Story = {
  name: 'Fullscreen: Nav',
  args: {
    defaultState: 'fullscreen',
    defaultTab: 'nav',
    drawerData: MOCK_NAV_DATA,
  },
  render: (args) => (
    <div className="mx-auto flex h-dvh w-full max-w-[430px] flex-col border border-border bg-background pb-(--sab)">
      {header()}
      {/* Fullscreen hides the middle viewport; the drawer fills below the status bar. */}
      <BottomDrawer {...args} />
    </div>
  ),
};

const MOCK_ROUTED_NAV_DATA: BottomDrawerTabData = {
  ...MOCK_NAV_DATA,
  nodes: {
    ...MOCK_NAV_DATA.nodes,
    aaa: {
      id: 'aaa',
      name: 'Alpha',
      x: 110,
      y: 300,
      isDiscovered: true,
      hasSpaceport: true,
      isFrontier: false,
      safety: 'Safe',
      bodyCount: 3,
      resourceHints: ['He', 'C'],
    },
  },
  edges: [{ id: 'sol-aaa', sourceId: 'sol', targetId: 'aaa', distanceLY: 4, hasPirates: false }],
  activeRoute: ['aaa'],
  currentEnergy: 92,
  routeSheet: {
    destination: 'Alpha',
    hops: 1,
    energyCost: 8,
    duration: '4m',
    arriveWith: 84,
    safety: { tone: 'success', label: 'Safe lane' },
    stakes: null,
    warpAvailable: true,
    blockedReason: null,
  },
};

/** Fixed-height Nav shell (UX-01): route summary pinned above the dock at any phone height. */
function NavViewportStory({ width, height }: { width: number; height: number }) {
  return (
    <div
      className="mx-auto flex w-full flex-col border border-border bg-background pb-(--sab)"
      style={{ width, height, maxWidth: width }}
    >
      {header()}
      <BottomDrawer defaultState="fullscreen" defaultTab="nav" drawerData={MOCK_ROUTED_NAV_DATA} />
    </div>
  );
}

export const FullscreenNavShort: Story = {
  name: 'Fullscreen: Nav (320x568 short)',
  render: () => <NavViewportStory width={320} height={568} />,
};

export const FullscreenNavTall: Story = {
  name: 'Fullscreen: Nav (430x932 tall)',
  render: () => <NavViewportStory width={430} height={932} />,
};

// ── 04 Interactive (controlled: tab switching & collapse toggle) ─────────

/**
 * BottomDrawerInteractiveDemo — fully controlled demo driving the drawer from
 * external state (buttons) while tabs and the handle remain directly
 * interactive.
 */
function BottomDrawerInteractiveDemo() {
  const [activeTab, setActiveTab] = useState<BottomDrawerTab>('cargo');
  const [drawerState, setDrawerState] = useState<DrawerState>('collapsed');

  return (
    <DrawerStory drawerState={drawerState}>
      <div className="space-y-2">
        <p className="text-[10px] font-medium text-secondary-foreground">State</p>
        <div className="flex gap-2">
          <button
            onClick={() => setDrawerState('collapsed')}
            className="flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-[10px] font-medium hover:bg-secondary/30"
          >
            Collapsed
          </button>
          <button
            onClick={() => setDrawerState('expanded')}
            className="flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-[10px] font-medium hover:bg-secondary/30"
          >
            Expanded
          </button>
          <button
            onClick={() => setDrawerState('fullscreen')}
            className="flex-1 rounded-lg border border-border bg-background px-2 py-1.5 text-[10px] font-medium hover:bg-secondary/30"
          >
            Fullscreen
          </button>
        </div>
        <p className="text-[10px] font-medium text-secondary-foreground">
          Active tab: <span className="font-mono text-primary">{activeTab}</span>
        </p>
        <p className="text-[10px] text-muted-foreground">
          Tap any tab to switch (Nav &rarr; fullscreen), tap the active tab or the handle to
          collapse.
        </p>
        <BottomDrawer
          drawerState={drawerState}
          onDrawerStateChange={setDrawerState}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          drawerData={{
            cargoHold: [{ symbol: 'Fe', quantity: 7 }],
            discoveredElementIds: [7, 26],
            logEntries: MOCK_LOG_ENTRIES,
            ...MOCK_NAV_DATA,
          }}
        />
      </div>
    </DrawerStory>
  );
}

export const Interactive: Story = {
  name: 'Interactive',
  render: () => <BottomDrawerInteractiveDemo />,
};

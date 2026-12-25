import type { Meta, StoryObj } from '@storybook/react';
import { buildStarMapDetail } from '@/app/mapDetailView';
import { MapReadoutText } from '@/components/map/MapReadoutText';
import { RouteEdge } from '@/components/map/RouteEdge';
import { SectorBackdrop } from '@/components/map/SectorBackdrop';
import { SystemOrbits } from '@/components/map/SystemOrbits';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { RouteEdge as Edge, StarNode } from '@/engine/mapTypes';
import { layoutSystemOrbits } from '@/engine/systemOrbitLayout';
import { ELEMENTS } from '@/lib/elements';
import { createProjection } from '@/lib/mapProjection';
import { bodyReadout, portReadout } from '@/lib/mapReadoutText';
import type { MapBodyDetail } from '@/lib/mapDetail';
import type { MapZoomTier } from '@/lib/mapZoomTier';

/**
 * The building blocks of each zoom tier on their own, one story per tier: the seeded backdrop
 * and Sol graticule (sector), lane styling (nav), an opened system (system) and the crisp
 * body / starport text blocks (deep).
 */
const SEED = 'storybook-tier-parts-2026';
const STATE = {
  ...createInitialGameState(SEED),
  scannedSystemIds: ['sol'],
  revealedNodeIds: ['sol'],
  scannedBodyIds: (createInitialGameState(SEED).universeBodies.sol ?? []).map((b) => b.id),
  discoveredElementIds: ELEMENTS.slice(0, 40).map((e) => e.atomicNumber),
  cargo: { Fe: 3 },
};
const DETAIL = buildStarMapDetail(STATE);
const SOL = DETAIL.systems.sol;

const FRAME = { width: 390, height: 600 };

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width={FRAME.width}
      height={FRAME.height}
      className="bg-background"
      role="img"
      aria-label="Star Map tier part"
    >
      {children}
    </svg>
  );
}

function SectorPart({ tier }: { tier: MapZoomTier }) {
  const scale = tier === 'sector' ? 0.4 : 0.9;
  const projection = createProjection({ x: FRAME.width / 2, y: FRAME.height / 2, scale });
  return (
    <Frame>
      <SectorBackdrop backdrop={DETAIL.backdrop} projection={projection} tier={tier} />
    </Frame>
  );
}

const star = (id: string, x: number): StarNode => ({
  id,
  name: id,
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});
const NODES = { a: star('a', 0), b: star('b', 5) };
const LANE: Edge = {
  id: 'a--b',
  sourceId: 'a',
  targetId: 'b',
  distanceLY: 4.76,
  hasPirates: false,
};

function NavPart() {
  const projection = createProjection({ x: 40, y: 80, scale: 1.2 });
  const variants = [
    { label: 'plain', isContract: false, isPirated: false },
    { label: 'contract', isContract: true, isPirated: false },
    { label: 'pirated', isContract: false, isPirated: true },
    { label: 'contract + pirated', isContract: true, isPirated: true },
  ];
  return (
    <Frame>
      {variants.map((v, i) => (
        <g key={v.label} transform={`translate(0, ${i * 140})`}>
          <text x="12" y="24" fill="hsl(var(--muted-foreground))" fontSize="12">
            {v.label}
          </text>
          <RouteEdge
            edge={LANE}
            nodes={NODES}
            isActive={false}
            hopNumber={0}
            tier="nav"
            projection={projection}
            isContract={v.isContract}
            isPirated={v.isPirated}
          />
        </g>
      ))}
    </Frame>
  );
}

function SystemPart({ withColonies = false }: { withColonies?: boolean }) {
  const layout = layoutSystemOrbits(SEED, SOL.bodies);
  const bodies = withColonies
    ? SOL.bodies.map((body, i) => ({
        ...body,
        colony:
          i === 0
            ? ({ state: 'active', pct: 4 } as const)
            : i === 1
              ? ({ state: 'building', pct: 2 } as const)
              : null,
      }))
    : SOL.bodies;
  const planned = {
    node: { ...star('sol', 0), hasSpaceport: true },
    center: { x: FRAME.width / 2, y: FRAME.height / 2 },
    unitPx: 0.9,
    moonUnitPx: 0.9,
    layout,
    isFocus: false,
  };
  return (
    <Frame>
      <SystemOrbits planned={planned} originalSeed={SEED} bodies={bodies} detailed={false} />
    </Frame>
  );
}

const sampleBody = (extra: Partial<MapBodyDetail>): MapBodyDetail => ({
  id: 'demo',
  name: 'Sol c',
  kind: 'planet',
  parentBodyId: null,
  scanned: true,
  unsafe: false,
  colony: null,
  elements: [
    { symbol: 'Fe', knowledge: 'held' },
    { symbol: 'Au', knowledge: 'discovered' },
    { symbol: 'Xe', knowledge: 'undiscovered' },
  ],
  ...extra,
});

function DeepPart() {
  const port = SOL.port;
  return (
    <Frame>
      <MapReadoutText block={bodyReadout(sampleBody({}))} testId="demo-body" x={100} y={60} />
      <MapReadoutText
        block={bodyReadout(sampleBody({ name: 'Brine', unsafe: true }))}
        testId="demo-unsafe"
        x={290}
        y={60}
      />
      {port ? (
        <MapReadoutText block={portReadout(port)} testId="demo-port" x={FRAME.width / 2} y={200} />
      ) : null}
    </Frame>
  );
}

const meta: Meta = {
  title: '02-Core-Shell-And-Map/StarMapTierParts',
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
};

export default meta;
type Story = StoryObj;

export const Tier1_SectorBackdropAndGraticule: Story = {
  render: () => <SectorPart tier="sector" />,
  parameters: {
    docs: {
      description: {
        story:
          'Tier 1 (<0.75x): seeded nebula wisps and specks with a soft graticule of fine range rings and radial lines centred on Sol.',
      },
    },
  },
};

export const Tier2_NavLanes: Story = {
  render: () => <NavPart />,
  parameters: {
    docs: {
      description: {
        story:
          'Tier 2 (0.75x-1.5x): one-decimal lane distance; contract lanes get a halo, pirated lanes a rail and a ⚠ badge on the far side, both together keep both channels.',
      },
    },
  },
};

export const Tier2_BackdropFaded: Story = {
  render: () => <SectorPart tier="nav" />,
  parameters: {
    docs: { description: { story: 'The graticule and wisps stay, but quieter, at the nav tier.' } },
  },
};

export const Tier3_ExpandedSystem: Story = {
  render: () => <SystemPart />,
  parameters: {
    docs: {
      description: {
        story: 'Tier 3 (1.5x-3.5x): a scanned system opened into its host star, planets and moons.',
      },
    },
  },
};

export const Tier3_ColoniesMarked: Story = {
  render: () => <SystemPart withColonies />,
  parameters: {
    docs: {
      description: {
        story:
          'A solid green ring and pennant marks a body with an active mining colony; a dashed amber ring marks one still being built.',
      },
    },
  },
};

export const Tier4_DeepReadouts: Story = {
  render: () => <DeepPart />,
  parameters: {
    docs: {
      description: {
        story:
          'Tier 4 (>=3.5x): body names with held (●), discovered (✓) and unseen (?) elements, a red Unsafe line, and the starport stock with bids.',
      },
    },
  },
};

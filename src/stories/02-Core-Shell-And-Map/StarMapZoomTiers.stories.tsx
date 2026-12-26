import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within } from 'storybook/test';
import { stepMapZoom } from './mapZoomPlay';
import { buildStarMapDetail } from '@/app/mapDetailView';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { ActiveContract, GameState } from '@/engine/gameStateMachine.types';
import { findShortestPath } from '@/engine/routeEngine';
import { ELEMENTS } from '@/lib/elements';
import { buildKnownMapView } from '@/lib/knownMap';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import { piratedLaneIds } from '@/app/laneIntelView';
import { buildMapNodeTags } from '@/app/mapNodeView';

/**
 * Zoom is the only layer control. One real engine sector (Sol and its nearest systems revealed,
 * the first few scanned, a contract with a pirated lane on its route) is opened at each tier:
 * sector overview, route planning, expanded systems and the deep moon / starport readout.
 */
const SEED = 'storybook-zoom-tiers-2026';
const INITIAL: GameState = { ...createInitialGameState(SEED), gamePhase: 'STAR_SYSTEM_HUB' };

const distanceFromSol = (id: string) =>
  Math.hypot(INITIAL.universeNodes[id].x, INITIAL.universeNodes[id].y);
const BY_DISTANCE = Object.keys(INITIAL.universeNodes).sort(
  (a, b) => distanceFromSol(a) - distanceFromSol(b)
);
const REVEALED = BY_DISTANCE.slice(0, 12);
const SCANNED = BY_DISTANCE.slice(0, 5);

const KNOWN: GameState = {
  ...INITIAL,
  revealedNodeIds: REVEALED,
  scannedSystemIds: SCANNED,
  scannedBodyIds: SCANNED.flatMap((id) => (INITIAL.universeBodies[id] ?? []).map((b) => b.id)),
  discoveredElementIds: ELEMENTS.slice(0, 40).map((e) => e.atomicNumber),
  cargo: { Fe: 3, Au: 1 },
};

const { edges: KNOWN_EDGES } = buildKnownMapView(KNOWN);
/** The revealed system the longest known path away from Sol: a multi-hop contract run. */
const ROUTES = REVEALED.map((id) => findShortestPath(KNOWN_EDGES, 'sol', id) ?? ['sol']);
const ROUTE = ROUTES.reduce((best, path) => (path.length > best.length ? path : best), ['sol']);
const CONTRACT_DESTINATION = ROUTE[ROUTE.length - 1];
const FIRST_LANE = KNOWN_EDGES.find(
  (e) =>
    (e.sourceId === ROUTE[0] && e.targetId === ROUTE[1]) ||
    (e.targetId === ROUTE[0] && e.sourceId === ROUTE[1])
);
const CONTRACT: ActiveContract = {
  id: 'story-contract',
  kind: 'passenger',
  distanceTier: 'mid_range',
  deadlineBucket: 'untimed',
  passengerName: 'Ada Vega',
  originSystemId: 'sol',
  destinationSystemId: CONTRACT_DESTINATION,
  hopCount: ROUTE.length - 1,
  timeLimitSeconds: null,
  bidCredits: 400,
  depositCredits: 40,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: null,
};
const WITH_CONTRACT: GameState = {
  ...KNOWN,
  activeContracts: [CONTRACT],
  knownPirateEdgeIds: FIRST_LANE ? [FIRST_LANE.id] : [],
};

type Frame = 'ios' | 'desktop';
const FRAMES: Record<Frame, { width: number; height: number }> = {
  ios: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
};

interface TierDemoProps {
  frame: Frame;
  state: 'known' | 'contract';
  tier: MapZoomTier;
}

function TierDemo({ frame, state }: TierDemoProps) {
  const { width, height } = FRAMES[frame];
  const game = state === 'contract' ? WITH_CONTRACT : KNOWN;
  const { nodes, edges } = buildKnownMapView(game);
  return (
    <div className="flex bg-background" style={{ width, height, maxWidth: '100%' }}>
      <StarMapCanvas
        nodes={nodes}
        edges={edges}
        detail={buildStarMapDetail(game)}
        piratedEdgeIds={piratedLaneIds(game, edges)}
        nodeTags={buildMapNodeTags(game, nodes)}
        currentLocationId="sol"
        routeAnchorId="sol"
        activeRoute={ROUTE.slice(1, 3)}
        mode="edit_route"
        inspectedNodeId={null}
        unifiedInteraction={frame === 'desktop'}
        onModeChange={() => {}}
        onEditModeNodeTap={() => {}}
        onInfoModeNodeTap={() => {}}
      />
    </div>
  );
}

const meta: Meta<typeof TierDemo> = {
  title: '02-Core-Shell-And-Map/StarMapZoomTiers',
  component: TierDemo,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof TierDemo>;

/** Zooms with the map's own controls until the canvas reports `tier`, then centres on Sol. */
async function openAtTier(canvasElement: HTMLElement, tier: MapZoomTier) {
  const canvas = within(canvasElement);
  const root = canvas.getByTestId('star-map-canvas');
  for (let i = 0; i < 40 && root.getAttribute('data-zoom-tier') !== tier; i++) {
    await stepMapZoom(canvasElement, tier === 'sector' ? 'out' : 'in');
  }
  const focus = canvas.getByTestId('ship-focus-button');
  if (focus.getAttribute('data-step') === 'recenter') await userEvent.click(focus);
}

const story = (
  frame: Frame,
  state: TierDemoProps['state'],
  tier: MapZoomTier,
  note: string
): Story => ({
  args: { frame, state, tier },
  play: ({ canvasElement, args }) => openAtTier(canvasElement, args.tier),
  parameters: { docs: { description: { story: note } } },
});

const SECTOR =
  'Far sector: seeded nebula wisps and a compass wheel centred on Sol, systems as compact dots (barren ones faded, ports ringed, unscanned ones dashed amber) and whole-number lane distances.';
const NAV =
  'Route planning: system names, one-decimal lane distances, numbered hops along the plan and the contract lane highlighted.';
const SYSTEM =
  'Scanned systems open into their host star, planets and moons in the orbit art. Unscanned systems stay single dots.';
const DEEP =
  'Deep zoom: crisp text under each body with its Unsafe warning (scanned unsafe bodies only) and its elements marked held (●), discovered (✓) or unseen (?); a starport lists its stock with bids and an ellipsis for the rest.';
const OVERLAP =
  'A lane that is both on the contract route and known-pirated: the contract stroke and halo carry the route, a red dashed rail and a ⚠ badge on the other side carry the hazard, and the distance pill stays plain.';

export const IosSectorOverview = story('ios', 'known', 'sector', SECTOR);
export const IosRoutePlanning = story('ios', 'contract', 'nav', NAV);
export const IosExpandedSystems = story('ios', 'known', 'system', SYSTEM);
export const IosDeepMoonAndStarport = story('ios', 'known', 'deep', DEEP);
export const IosContractAndPirateOverlap = story('ios', 'contract', 'nav', OVERLAP);
export const DesktopSectorOverview = story('desktop', 'known', 'sector', SECTOR);
export const DesktopRoutePlanning = story('desktop', 'contract', 'nav', NAV);
export const DesktopExpandedSystems = story('desktop', 'known', 'system', SYSTEM);
export const DesktopContractAndPirateOverlap = story('desktop', 'contract', 'nav', OVERLAP);
export const DesktopDeepMoonAndStarport = story('desktop', 'known', 'deep', DEEP);

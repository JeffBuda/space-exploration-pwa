import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within } from 'storybook/test';
import { StarMapCanvas } from '@/components/map/StarMapCanvas';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';

/**
 * Zoom spreads stars apart; it never inflates text or strokes. Every story renders the same
 * dense cluster (stars 1.5-4 LY apart, so labels crowd at 0.25x) in a fixed iOS or desktop frame
 * and steps the zoom with the real +/- buttons: ~0.25x (zoomed out), the auto-fit scale
 * (~1x) and 3.0x (zoomed in). Label font sizes and lane strokes are identical in all of them.
 */
const star = (id: string, name: string, x: number, y: number, o: Partial<StarNode> = {}) =>
  ({
    id,
    name,
    x,
    y,
    isDiscovered: true,
    hasSpaceport: false,
    isFrontier: false,
    safety: 'Safe',
    bodyCount: 3,
    resourceHints: [],
    ...o,
  }) satisfies StarNode;

const NODE_LIST: StarNode[] = [
  star('sol', 'Sol', 0, 0, { hasSpaceport: true }),
  star('alpha', 'Alpha Centauri', 2.2, 1.4),
  star('barnard', "Barnard's Star", -1.8, 2.4),
  star('wolf', 'Wolf 359', 3.6, -1.6, { isFrontier: true }),
  star('lalande', 'Lalande 21185', -3.1, -1.3, { hasSpaceport: true }),
  star('sirius', 'Sirius', 1.1, -3.4, { isFrontier: true }),
];
const NODES: Record<string, StarNode> = Object.fromEntries(NODE_LIST.map((n) => [n.id, n]));

const lane = (a: string, b: string, distanceLY: number): RouteEdge => ({
  id: `${a}-${b}`,
  sourceId: a,
  targetId: b,
  distanceLY,
  hasPirates: false,
});
const EDGES: RouteEdge[] = [
  lane('sol', 'alpha', 2.6),
  lane('sol', 'barnard', 3),
  lane('sol', 'wolf', 3.9),
  lane('sol', 'lalande', 3.4),
  lane('sol', 'sirius', 3.6),
  lane('alpha', 'wolf', 3.1),
];

type Frame = 'ios' | 'desktop';
const FRAMES: Record<Frame, { width: number; height: number }> = {
  ios: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
};

interface ZoomDemoProps {
  frame: Frame;
  /** Zoom-in clicks (+) or zoom-out clicks (-) applied after the auto-fit. */
  zoomSteps: number;
}

function ZoomDemo({ frame }: ZoomDemoProps) {
  const { width, height } = FRAMES[frame];
  return (
    <div className="flex bg-background" style={{ width, height, maxWidth: '100%' }}>
      <StarMapCanvas
        nodes={NODES}
        edges={EDGES}
        currentLocationId="sol"
        routeAnchorId="sol"
        activeRoute={['alpha', 'wolf']}
        mode="edit_route"
        inspectedNodeId={null}
        onModeChange={() => {}}
        onEditModeNodeTap={() => {}}
        onInfoModeNodeTap={() => {}}
      />
    </div>
  );
}

const meta: Meta<typeof ZoomDemo> = {
  title: '02-Core-Shell-And-Map/StarMapZoom',
  component: ZoomDemo,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
};

export default meta;
type Story = StoryObj<typeof ZoomDemo>;

/** Clicks the map's own zoom buttons `steps` times (negative = zoom out). */
async function stepZoom(canvasElement: HTMLElement, steps: number) {
  const label = steps < 0 ? 'Zoom out' : 'Zoom in';
  const button = within(canvasElement).getByRole('button', { name: label });
  for (let i = 0; i < Math.abs(steps); i++) await userEvent.click(button);
}

const story = (frame: Frame, zoomSteps: number, description: string): Story => ({
  args: { frame, zoomSteps },
  play: ({ canvasElement, args }) => stepZoom(canvasElement, args.zoomSteps),
  parameters: { docs: { description: { story: description } } },
});

const OUT =
  'Zoomed out to the 0.1x floor (below 0.75x): off-route star names and idle lane pills fade out so crowded labels never overlap; the current system, route stops and hovered stars stay readable. Nodes stay tappable.';
const FIT =
  'Auto-fit on open: the whole dense cluster in view, labels shown, glyphs at natural size.';
const IN =
  'Zoomed in toward the 10x ceiling: spacing between the dense systems is far wider than at 0.1x while label type and lane strokes are unchanged (glyph scale is clamped to 0.9-1.2x).';

export const IosZoomedOut = story('ios', -20, OUT);
export const IosAutoFit = story('ios', 0, FIT);
export const IosZoomedIn = story('ios', 20, IN);
export const DesktopZoomedOut = story('desktop', -20, OUT);
export const DesktopAutoFit = story('desktop', 0, FIT);
export const DesktopZoomedIn = story('desktop', 20, IN);

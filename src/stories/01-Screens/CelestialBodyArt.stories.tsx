import type { Meta, StoryObj } from '@storybook/react';
import { CelestialBodyArt } from '@/components/celestial/CelestialBodyArt';
import { getBodyVisualSpec, type BodyVisualSpec } from '@/engine/celestialAppearance';

/** Searched seed: the crowded story bodies hit all five planet palettes and ring counts 0–3. */
const SEED = 'storybook-sector-13';
const planet = (id: string): BodyVisualSpec => getBodyVisualSpec(SEED, { id, kind: 'planet' });
const moon = (id: string): BodyVisualSpec => getBodyVisualSpec(SEED, { id, kind: 'moon' });

function Frame({
  spec,
  caption,
  muted = false,
}: {
  spec: BodyVisualSpec;
  caption: string;
  muted?: boolean;
}) {
  return (
    <figure className="w-40">
      <div className="aspect-square w-full overflow-hidden rounded-lg border border-border bg-card">
        <CelestialBodyArt spec={spec} muted={muted} />
      </div>
      <figcaption className="mt-1 text-center text-label text-muted-foreground">
        {caption}
      </figcaption>
    </figure>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-3">{children}</div>;
}

const meta: Meta = {
  title: 'Screens/CelestialBodyArt',
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          '**CelestialBodyArt**: the shared procedural planet/moon picture, painted from the canonical `BodyVisualSpec` (`getBodyVisualSpec(seed, body)` in the engine). The same seed + body renders identically in the system orbit view, the scan minigame, the lander, OrbitingScreen and MiningScreen. Examples use seed `storybook-sector-13`, searched to maximise palette and ring variety.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 390 }} className="bg-background p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj;

export const FullClarityHero: Story = {
  name: '01 Full-clarity planet',
  render: () => (
    <div className="mx-auto aspect-square w-full max-w-[min(100%,50dvh)] overflow-hidden rounded-lg border border-border bg-card">
      <CelestialBodyArt spec={planet('gallery-18')} />
    </div>
  ),
};

export const EveryPalette: Story = {
  name: '02 Every palette',
  render: () => (
    <Row>
      <Frame spec={planet('gallery-2')} caption="Saturn gold" />
      <Frame spec={planet('gallery-1')} caption="Earth ocean" />
      <Frame spec={planet('gallery-0')} caption="Neptune azure" />
      <Frame spec={planet('gallery-3')} caption="Crimson super-Jovian" />
      <Frame spec={planet('gallery-10')} caption="Violet nebula world" />
    </Row>
  ),
};

export const EveryRingCount: Story = {
  name: '03 Every ring count (Saturn gold)',
  render: () => (
    <Row>
      <Frame spec={planet('gallery-2')} caption="0 rings" />
      <Frame spec={planet('gallery-31')} caption="1 ring" />
      <Frame spec={planet('gallery-5')} caption="2 rings" />
      <Frame spec={planet('gallery-4')} caption="3 rings" />
    </Row>
  ),
};

export const BarrenMoons: Story = {
  name: '04 Barren moons (never ringed)',
  render: () => (
    <Row>
      <Frame spec={moon('a-e1')} caption="Ashen marble" />
      <Frame spec={moon('a-c2')} caption="Rust crater" />
      <Frame spec={moon('a-c1')} caption="Azure shard" />
      <Frame spec={moon('a-b1')} caption="Violet shard" />
    </Row>
  ),
};

export const MutedUntilScanned: Story = {
  name: '05 Muted until scanned',
  render: () => (
    <Row>
      <Frame spec={planet('gallery-1')} caption="Unscanned (muted)" muted />
      <Frame spec={planet('gallery-1')} caption="Scanned" />
    </Row>
  ),
};

export const ScanProgression: Story = {
  name: '06 Scan progression (10 → 256 cells)',
  render: () => (
    <Row>
      {[10, 32, 96, 256].map((gridCells) => (
        <figure key={gridCells} className="w-40">
          <div className="aspect-square w-full overflow-hidden rounded-lg border border-border bg-card">
            <CelestialBodyArt spec={planet('gallery-18')} gridCells={gridCells} />
          </div>
          <figcaption className="mt-1 text-center text-label text-muted-foreground">
            {gridCells} cells
          </figcaption>
        </figure>
      ))}
    </Row>
  ),
};

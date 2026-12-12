import type { Meta, StoryObj } from '@storybook/react';
import { StarSystemOrbitView } from '@/components/screens/StarSystemOrbitView';
import { StarSystemScreen } from '@/components/screens/StarSystemScreen';
import type { CelestialBody } from '@/lib/game';
import { ADV_LONG_BODY_NAME } from '@/stories/adversarialContent';

function body(id: string, name: string, over: Partial<CelestialBody> = {}): CelestialBody {
  return {
    id,
    name,
    type: 'planet',
    parentBodyId: null,
    safety: 'safe',
    preScanHints: [],
    scanned: false,
    minableElements: [],
    ...over,
  };
}

const moon = (id: string, name: string, parent: string, over: Partial<CelestialBody> = {}) =>
  body(id, name, { type: 'moon', parentBodyId: parent, ...over });

const COMPACT: CelestialBody[] = [
  body('c-b', 'Kepler b', { preScanHints: ['Fe', 'Si'] }),
  body('c-c', 'Kepler c', { safety: 'unsafe', preScanHints: ['C', 'S', 'Fe'] }),
  moon('c-c1', 'Kepler c-1', 'c-c', { preScanHints: ['Ti'] }),
];

const CROWDED: CelestialBody[] = [
  body('a-b', 'Alpher b', { preScanHints: ['O', 'N', 'Ti', 'Fe'] }),
  moon('a-b1', 'Alpher b-1', 'a-b', { preScanHints: ['Si'] }),
  body('a-c', 'Alpher c', { safety: 'unsafe', preScanHints: ['H', 'He'] }),
  moon('a-c1', 'Alpher c-1', 'a-c', { safety: 'unsafe', preScanHints: ['Au', 'Ag'] }),
  moon('a-c2', 'Alpher c-2', 'a-c'),
  body('a-d', 'Alpher d', { preScanHints: ['Mg', 'Al', 'Ca', 'Fe', 'Si'] }),
  body('a-e', 'Alpher e', { safety: 'unsafe', preScanHints: ['U'] }),
  moon('a-e1', 'Alpher e-1', 'a-e', { preScanHints: ['Li'] }),
  body('a-f', 'Alpher f', { preScanHints: ['Cu', 'Zn'] }),
  body('a-g', 'Alpher g'),
];

const SEED = 'storybook-sector-2026';

const meta: Meta<typeof StarSystemOrbitView> = {
  title: 'Screens/StarSystemOrbitView',
  component: StarSystemOrbitView,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div style={{ width: 390, height: 844 }} className="bg-background p-4">
        <Story />
      </div>
    ),
  ],
  args: { originalSeed: SEED, systemId: 'kepler', systemName: 'Kepler', bodies: COMPACT },
};
export default meta;

type Story = StoryObj<typeof StarSystemOrbitView>;

export const CompactSystem: Story = {};

export const CrowdedSystem: Story = {
  args: { systemId: 'alpher', systemName: 'Alpher', bodies: CROWDED },
};

export const ZoomedOut: Story = {
  args: { systemId: 'alpher', systemName: 'Alpher', bodies: CROWDED, initialZoom: 0.6 },
};

export const ZoomedIn: Story = {
  args: { systemId: 'alpher', systemName: 'Alpher', bodies: CROWDED, initialZoom: 2.5 },
};

export const SelectedBody: Story = {
  args: { selectedBodyId: 'c-c' },
};

export const ScannedBodies: Story = {
  args: {
    bodies: COMPACT.map((b) => ({ ...b, scanned: true })),
    selectedBodyId: 'c-c1',
  },
};

export const RingedScannedWorlds: Story = {
  args: {
    systemId: 'alpher',
    systemName: 'Alpher',
    bodies: CROWDED.map((b) => ({ ...b, scanned: true })),
    selectedBodyId: 'a-g',
  },
};

export const ScreenWithToggle: StoryObj<typeof StarSystemScreen> = {
  render: () => (
    <StarSystemScreen
      systemName="Alpher"
      systemId="alpher"
      originalSeed={SEED}
      bodies={CROWDED}
      onSelectBody={() => {}}
    />
  ),
};

export const AdversarialContent: Story = {
  args: {
    systemId: 'adversarial',
    systemName: 'Alpha Centauri Proxima Station',
    bodies: CROWDED.map((b, i) => ({
      ...b,
      id: `adv-${b.id}`,
      name: `${ADV_LONG_BODY_NAME} ${i + 1}`,
      preScanHints: b.preScanHints.length >= 4 ? b.preScanHints : [...b.preScanHints, 'Fe', 'Ni'],
    })),
    selectedBodyId: 'adv-a-c',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Adversarial content (BT-9): a crowded system whose every body carries the longest realistic name plus a full hint set. Orbit labels must remain readable inside the viewport (canvas-declared overlap is the documented exception, asserted in the BT-9 spec only for containment). Fixtures come from `src/stories/adversarialContent.ts`; see `storybook-adversarial.spec.ts`.',
      },
    },
  },
};

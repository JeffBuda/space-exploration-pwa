import type { Meta, StoryObj } from '@storybook/react';
import { userEvent, within } from 'storybook/test';
import { SelectionSheet } from '@/components/elements/SelectionSheet';
import { SelectionDetails } from '@/components/map/SelectionDetails';
import { noop } from '@/lib/noop';
import type { SelectionBodiesView } from '@/lib/selectionSheetView';

const NOT_SCANNED: SelectionBodiesView = {
  summary: 'None scanned yet',
  lines: [
    { id: 'b1', name: 'Born b', kind: 'Planet', elements: null },
    { id: 'b2', name: 'Born c', kind: 'Planet', elements: null },
    { id: 'b2a', name: 'Born ca', kind: 'Moon of Born c', elements: null },
  ],
};

const PARTLY_SCANNED: SelectionBodiesView = {
  summary: '2 of 3 scanned',
  lines: [
    {
      id: 'b1',
      name: 'Born b',
      kind: 'Planet',
      elements: [
        { symbol: 'Fe', name: 'Iron' },
        { symbol: 'Ni', name: 'Nickel' },
        { symbol: 'Si', name: 'Silicon' },
      ],
    },
    { id: 'b2', name: 'Born c', kind: 'Planet', elements: null },
    { id: 'b2a', name: 'Born ca', kind: 'Moon of Born c', elements: [] },
  ],
};

interface SystemSheetDemoProps {
  visited: boolean;
  bodies: SelectionBodiesView | null;
}

/** The tapped-star sheet as the map shows it, with its details expanded. */
function SystemSheetDemo({ visited, bodies }: SystemSheetDemoProps) {
  return (
    <SelectionSheet
      title="Born"
      subtitle="Star system · Discovered"
      action={{
        label: 'Chart course',
        ariaLabel: 'Chart course to Born',
        icon: 'route',
        onPress: noop,
      }}
      onClose={noop}
    >
      <SelectionDetails
        details={{
          kind: 'system',
          facts: [
            { label: 'Status', value: 'Discovered' },
            { label: 'Visited', value: visited ? 'Yes' : 'No' },
            { label: 'Spaceport', value: 'None' },
            { label: 'Bodies', value: String(bodies?.lines.length ?? 3) },
          ],
          bodies,
          badges: [],
        }}
      />
    </SelectionSheet>
  );
}

const meta: Meta<typeof SystemSheetDemo> = {
  title: '02-Core-Shell-And-Map/SystemBodyList',
  component: SystemSheetDemo,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'What the tapped-star sheet says of a system’s bodies. **Visited** reads Yes or No. Once the ship has been there, or a probe has scanned it, every body is listed: a scanned body shows the elements it can yield, the rest read **Not scanned**. A star never visited and never probed lists no bodies, because they are unknown.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="relative h-[560px] overflow-hidden bg-space">
        <div className="absolute inset-x-0 bottom-0">
          <Story />
        </div>
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Show details/ }));
  },
};

export default meta;
type Story = StoryObj<typeof SystemSheetDemo>;

export const _01_NeverVisited: Story = {
  name: '01_NeverVisited',
  args: { visited: false, bodies: null },
};

export const _02_VisitedNothingScanned: Story = {
  name: '02_VisitedNothingScanned',
  args: { visited: true, bodies: NOT_SCANNED },
};

export const _03_PartlyScanned: Story = {
  name: '03_PartlyScanned',
  args: { visited: true, bodies: PARTLY_SCANNED },
};

export const _04_ProbedNeverVisited: Story = {
  name: '04_ProbedNeverVisited',
  args: {
    visited: false,
    bodies: {
      summary: '3 of 3 scanned',
      lines: PARTLY_SCANNED.lines.map((line) => ({
        ...line,
        elements: line.elements ?? [{ symbol: 'C', name: 'Carbon' }],
      })),
    },
  },
};

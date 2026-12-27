import type { Meta, StoryObj } from '@storybook/react';
import { RevealCard } from '@/components/elements/RevealCard';
import { ELEMENTS } from '@/lib/elements';
import { periodicPosition, rowNeighbours } from '@/lib/periodicPosition';

function cardFor(symbol: string, found: readonly number[]) {
  const element = ELEMENTS.find((e) => e.symbol === symbol) ?? ELEMENTS[0];
  return {
    element,
    ...periodicPosition(element.atomicNumber),
    discoveredCount: found.length,
    totalCount: 118,
    neighbours: rowNeighbours(element.atomicNumber).map((e) => ({
      symbol: e.symbol,
      atomicNumber: e.atomicNumber,
      discovered: found.includes(e.atomicNumber),
    })),
  };
}

const meta: Meta<typeof RevealCard> = {
  title: '00-Elemental-UI/RevealCard',
  component: RevealCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**RevealCard**: the body of the first-discovery moment. A rarity-tinted tile (pulsing only under `motion-safe`), the name, period and group (f-block elements have no group), the Codex counter, and the neighbours in its row. It sits inside a `ModalSheet` with `variant="takeover"`.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof RevealCard>;

export const _01_CommonElement: Story = {
  name: '01_CommonElement',
  render: () => (
    <div className="p-4">
      <RevealCard {...cardFor('Fe', [1, 25, 26])} />
    </div>
  ),
};

export const _02_Legendary: Story = {
  name: '02_Legendary',
  render: () => (
    <div className="p-4">
      <RevealCard {...cardFor('Au', [1, 79])} />
    </div>
  ),
};

export const _03_FBlock: Story = {
  name: '03_FBlock',
  render: () => (
    <div className="p-4">
      <RevealCard {...cardFor('Ce', [1, 58])} />
    </div>
  ),
};

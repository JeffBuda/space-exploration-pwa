import type { Meta, StoryObj } from '@storybook/react';
import { FinancialsTab } from '@/components/layout/drawer/FinancialsTab';
import { buildFinancialsView } from '@/app/financialsView';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';

const SEED = 'sol-prime-001';
const START: GameState = { ...createInitialGameState(SEED), credits: 850, cargo: { Fe: 12 } };

const withLoans = (state: GameState): GameState => {
  const bank: GameState = { ...state, gamePhase: 'SPACEPORT_BANK' };
  const first = gameReducer(bank, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } });
  const second = gameReducer(first, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-2' } });
  return { ...second, gamePhase: 'STAR_SYSTEM_HUB' };
};

const meta: Meta<typeof FinancialsTab> = {
  title: '02-Bottom-Drawer/FinancialsTab',
  component: FinancialsTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          "Comms ▸ Financials: a simple balance sheet computed on demand by the engine (credits and cargo at average prices against bank loans at today's payoff and any overdraft), the net worth that results, and the hourly bills the ship has to cover.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof FinancialsTab>;

export const DebtFree: Story = { args: { view: buildFinancialsView(START) } };

export const WithLoans: Story = { args: { view: buildFinancialsView(withLoans(START)) } };

export const UnderWater: Story = {
  args: { view: buildFinancialsView({ ...withLoans(START), credits: -60, cargo: {} }) },
};

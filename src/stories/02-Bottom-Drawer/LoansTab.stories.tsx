import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';
import { LoansTab } from '@/components/layout/drawer/LoansTab';
import { buildActiveLoanViews } from '@/app/bankView';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { noop } from '@/lib/noop';

const BANK: GameState = {
  ...createInitialGameState('sol-prime-001'),
  gamePhase: 'SPACEPORT_BANK',
  credits: 2000,
};

const borrowTwice = (state: GameState): GameState =>
  gameReducer(gameReducer(state, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } }), {
    type: 'TAKE_LOAN',
    payload: { offerId: 'sol-loan-2' },
  });

const meta: Meta<typeof LoansTab> = {
  title: '02-Bottom-Drawer/LoansTab',
  component: LoansTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          'Comms ▸ Loans: active bank loans with payoff figures and Pay Balance behind a confirmation sheet. Ordered after Financials in the Comms tab&rsquo;s sub-tabs.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof LoansTab>;

export const TwoLoans: Story = {
  args: { loans: buildActiveLoanViews(borrowTwice(BANK)), onPayoffLoan: noop },
};

export const ConfirmSheetOpen: Story = {
  args: { loans: buildActiveLoanViews(borrowTwice(BANK)), onPayoffLoan: noop },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click((await canvas.findAllByRole('button', { name: /pay balance/i }))[0]);
    const sheet = within(document.body);
    await expect(await sheet.findByRole('dialog')).toBeInTheDocument();
    await expect(sheet.getByText('Pay off loan #1?')).toBeInTheDocument();
  },
};

export const Empty: Story = {
  args: { loans: [], onPayoffLoan: noop },
};

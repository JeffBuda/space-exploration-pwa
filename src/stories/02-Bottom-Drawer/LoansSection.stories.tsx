import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, within } from 'storybook/test';
import { LoansSection } from '@/components/layout/drawer/LoansSection';
import { buildActiveLoanViews } from '@/app/bankView';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getLoanPayoffCredits } from '@/engine/loans';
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

const meta: Meta<typeof LoansSection> = {
  title: '02-Bottom-Drawer/LoansSection',
  component: LoansSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          "Comms ▸ Loans (Loans tab, after Financials). Each loan is numbered the way StarBot numbers it (`payoff loan 2`). Pay Balance opens a confirmation sheet with the payoff, the cash left afterwards and a warning when that will not cover the next hour's bills; a payoff the engine refuses is disabled with its reason beside it.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof LoansSection>;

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

export const LowReserveWarning: Story = {
  args: {
    loans: (() => {
      const taken = borrowTwice(BANK);
      const payoff = getLoanPayoffCredits(taken.activeLoans[0]);
      return buildActiveLoanViews({ ...taken, credits: payoff + 2 });
    })(),
    onPayoffLoan: noop,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click((await canvas.findAllByRole('button', { name: /pay balance/i }))[0]);
    await expect(await within(document.body).findByTestId('reserve-warning')).toBeInTheDocument();
  },
};

export const CannotAffordPayoff: Story = {
  args: {
    loans: buildActiveLoanViews({ ...borrowTwice(BANK), credits: 10 }),
    onPayoffLoan: noop,
  },
};

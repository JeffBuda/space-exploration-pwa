import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { Screen } from '@/components/layout/Screen';
import {
  SpaceportBankScreen,
  SpaceportBankActionDock,
} from '@/components/screens/SpaceportBankScreen';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { buildActiveLoanViews, buildBankView } from '@/app/bankView';
import { noop } from '@/lib/noop';

const SEED = 'sol-prime-001';
const START: GameState = {
  ...createInitialGameState(SEED),
  gamePhase: 'SPACEPORT_BANK',
  credits: 850,
};

function wholeSector(state: GameState): GameState {
  return {
    ...state,
    revealedNodeIds: Object.keys(state.universeNodes),
    scannedSystemIds: Object.keys(state.universeNodes),
  };
}

function BankDemo({ initial }: { initial: GameState }) {
  const [state, setState] = useState(initial);
  const bank = buildBankView(state);
  const name = state.universeNodes[state.currentLocationId]?.name ?? 'Sol';
  return (
    <Screen
      hudTitle="Bank"
      systemName={name}
      credits={state.credits}
      energy={state.currentEnergy}
      tabs={['nav', 'cargo', 'chat', 'log', 'game', 'debug']}
      actionDock={<SpaceportBankActionDock onLeave={noop} />}
    >
      <SpaceportBankScreen
        systemName={name}
        offers={bank.offers}
        activeLoans={buildActiveLoanViews(state)}
        activeCount={bank.activeCount}
        maxActive={bank.maxActive}
        onTakeLoan={(offerId) =>
          setState((current) => gameReducer(current, { type: 'TAKE_LOAN', payload: { offerId } }))
        }
      />
    </Screen>
  );
}

const meta: Meta<typeof SpaceportBankScreen> = {
  title: '01-Screens/Spaceport Bank',
  component: SpaceportBankScreen,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Spaceport bank: deterministic per-port loan offers (engine `getPortLoanOffers`), slot usage, and held loans with payoff figures. Taking a loan here credits the principal and bills hourly until settled.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof SpaceportBankScreen>;

export const OffersAtSol: Story = {
  render: () => <BankDemo initial={START} />,
};

export const WithActiveLoans: Story = {
  render: () => {
    const taken = gameReducer(START, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-2' } });
    const aged = gameReducer(taken, {
      type: 'TICK',
      payload: { deltaMs: 5 * 3600_000, deltaSeconds: 5 * 3600 },
    });
    return <BankDemo initial={aged} />;
  },
};

export const LoanLimitReached: Story = {
  render: () => {
    let state = wholeSector({ ...START, credits: 5000 });
    for (let i = 0; i < 5; i += 1) {
      state = gameReducer(state, { type: 'TAKE_LOAN', payload: { offerId: 'sol-loan-1' } });
    }
    return <BankDemo initial={state} />;
  },
};

export const TermsSheetOpen: Story = {
  render: () => <BankDemo initial={START} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click((await canvas.findAllByRole('button', { name: /take loan of/i }))[0]);
    const sheet = within(document.body);
    await expect(await sheet.findByRole('dialog')).toBeInTheDocument();
    await expect(sheet.getByLabelText('Loan terms')).toBeInTheDocument();
  },
};

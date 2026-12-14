import type { Meta, StoryObj } from '@storybook/react';
import { TransitConfirmModal } from '@/components/elements/TransitConfirmModal';
import { noop } from '@/lib/noop';
import type { TransitConfirmationView } from '@/engine/gameStateMachine.types';

const STANDARD: TransitConfirmationView = {
  currentSystemName: 'Sol',
  destinationSystemName: 'Hertz',
  travelDurationSeconds: 180,
  travelDuration: '3m',
  energyCost: 3,
  currentEnergy: 80,
  projectedEnergyAfterLaunch: 77,
  upfrontExpenseCredits: 1,
  currentCredits: 100,
  projectedCreditsAfterDeparture: 99,
  energyShortfall: 0,
  variant: 'standard',
  canDepart: true,
  isLowEnergy: false,
  isCreditStrained: false,
  isDebtWarning: false,
  nearestContractRemainingSeconds: null,
  hasPirateRisk: false,
  pirateLaneKnown: false,
};

const meta: Meta<typeof TransitConfirmModal> = {
  title: '00-Elemental-UI/TransitConfirmModal',
  component: TransitConfirmModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { defaultViewport: 'iphone15' },
    docs: {
      description: {
        component:
          '**TransitConfirmModal**: the pre-departure confirmation for one hop, shown wherever the player taps Continue Route or Begin Transit. It states the travel time, energy cost and upfront credit burn (charged by `ENGAGE_WARP` in the engine), the current balances and the projected post-departure snapshot, plus reserve, contract-deadline and pirate-risk callouts when they apply. **Abort** changes nothing; **Begin Transit** is disabled when energy is short or the burn would breach the bankruptcy limit. Copy and projections come from `buildTransitConfirmViewModel` in the engine.',
      },
    },
  },
  args: { open: true, view: STANDARD, onConfirm: noop, onAbort: noop },
};

export default meta;
type Story = StoryObj<typeof TransitConfirmModal>;

export const _01_Standard: Story = { name: '01_Standard' };

export const _02_LowEnergy: Story = {
  name: '02_LowEnergy',
  args: {
    view: {
      ...STANDARD,
      variant: 'low_energy',
      isLowEnergy: true,
      currentEnergy: 20,
      projectedEnergyAfterLaunch: 17,
    },
  },
};

export const _03_LowCreditsDebtWarning: Story = {
  name: '03_LowCreditsDebtWarning',
  args: {
    view: {
      ...STANDARD,
      variant: 'debt_warning',
      canDepart: false,
      isDebtWarning: true,
      isCreditStrained: true,
      currentCredits: -95,
      upfrontExpenseCredits: 20,
      projectedCreditsAfterDeparture: -115,
    },
  },
};

export const _04_BothLowWithContractAndPirate: Story = {
  name: '04_BothLowWithContractAndPirate',
  args: {
    view: {
      ...STANDARD,
      variant: 'both_low',
      isLowEnergy: true,
      isCreditStrained: true,
      currentEnergy: 18,
      projectedEnergyAfterLaunch: 15,
      currentCredits: 6,
      projectedCreditsAfterDeparture: 5,
      nearestContractRemainingSeconds: 125,
      hasPirateRisk: true,
      pirateLaneKnown: false,
    },
  },
};

export const _05_InsufficientEnergy: Story = {
  name: '05_InsufficientEnergy',
  args: {
    view: {
      ...STANDARD,
      variant: 'insufficient_energy',
      canDepart: false,
      energyShortfall: 8,
      currentEnergy: 2,
      projectedEnergyAfterLaunch: -1,
    },
  },
};

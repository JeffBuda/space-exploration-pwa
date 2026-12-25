import { describe, expect, it, vi } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { ActiveContract, ExpiredContractNotice } from '@/engine/gameStateMachine.types';
import {
  acceptBlockReason,
  buildDeliveryItems,
  buildDueDeliveries,
  contractOrderLabel,
  contractPayout,
  deliveryBlockerReason,
  formatContractTime,
  formatDeadlineLabel,
  formatExpiredContractMessage,
  formatRoute,
  formatSlotUsage,
  readyDeliveries,
} from './contractView';

const nameOf = (id: string) => (id === 'sol' ? 'Sol' : 'Kepler');

const supply: ActiveContract = {
  id: 'job-sol-1',
  kind: 'element_supply',
  distanceTier: 'local',
  deadlineBucket: 'session',
  elementSymbol: 'Fe',
  elementQuantity: 6,
  originSystemId: 'sol',
  destinationSystemId: 'kepler',
  hopCount: 1,
  timeLimitSeconds: 600,
  bidCredits: 200,
  depositCredits: 20,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: 120,
};

describe('contractView', () => {
  it('words an order: passenger name, or "{qty} {Symbol} ({Name})"', () => {
    expect(contractOrderLabel({ kind: 'passenger', passengerName: 'Amara Okafor' })).toBe(
      'Amara Okafor'
    );
    expect(contractOrderLabel({ kind: 'passenger' })).toBe('Passenger');
    expect(contractOrderLabel(supply)).toBe('6 Fe (Iron)');
    expect(contractOrderLabel({ kind: 'element_supply', elementSymbol: 'Zz' })).toBe('0 Zz');
  });

  it('formats times (rounded up, DHMS) and slot usage', () => {
    expect(formatContractTime(3725)).toBe('1h 2m 5s');
    expect(formatContractTime(0.4)).toBe('1s');
    expect(formatContractTime(-5)).toBe('0s');
    expect(formatContractTime(null)).toBe('No deadline');
    expect(formatSlotUsage(2)).toBe('2 / 4');
    expect(formatRoute(supply, nameOf)).toBe('Sol → Kepler');
  });

  it('labels listing windows compactly: 5m, 45m, 8h, 3d, 90m, or No deadline', () => {
    expect(formatDeadlineLabel(300)).toBe('5m');
    expect(formatDeadlineLabel(45 * 60)).toBe('45m');
    expect(formatDeadlineLabel(8 * 3600)).toBe('8h');
    expect(formatDeadlineLabel(3 * 86400)).toBe('3d');
    expect(formatDeadlineLabel(90 * 60)).toBe('90m');
    expect(formatDeadlineLabel(75)).toBe('1m 15s');
    expect(formatDeadlineLabel(null)).toBe('No deadline');
    expect(formatDeadlineLabel(0)).toBe('No deadline');
  });

  it('explains why a contract cannot be accepted', () => {
    expect(acceptBlockReason({ depositCredits: 20 }, 100, 4)).toMatch(/slots are in use/);
    expect(acceptBlockReason({ depositCredits: 20 }, 5, 1)).toBe('Need 15 more CR for the deposit');
    expect(acceptBlockReason({ depositCredits: 20 }, 20, 3)).toBeUndefined();
  });

  it('words every delivery blocker', () => {
    for (const blocker of ['wrong_phase', 'wrong_location', 'expired', 'missing_cargo'] as const) {
      expect(deliveryBlockerReason(blocker).length).toBeGreaterThan(0);
    }
  });

  it('words the expiry alert once for Log and in-screen notice', () => {
    const notice: ExpiredContractNotice = {
      id: 'job-sol-1',
      kind: 'element_supply',
      title: '6 Fe',
      originSystemId: 'sol',
      destinationSystemId: 'kepler',
      depositCredits: 20,
      bidCredits: 200,
      expiredAtTick: 700,
    };
    expect(formatExpiredContractMessage(notice, nameOf, 3)).toBe(
      '6 Fe (Sol → Kepler). Deposit forfeited: -20 CR. Contract value: 200 CR. 3/4 active.'
    );
  });

  it('derives delivery status from the engine rule', () => {
    const base = createInitialGameState('contract-view-seed');
    const here = { ...base, gamePhase: 'STAR_SYSTEM_HUB' as const, currentLocationId: 'kepler' };
    const [short] = buildDeliveryItems({ ...here, activeContracts: [supply], cargo: { Fe: 1 } });
    expect(short).toMatchObject({ atDestination: true, blockReason: 'Not enough units in cargo' });
    expect(readyDeliveries([short])).toEqual([]);
    const [ready] = buildDeliveryItems({ ...here, activeContracts: [supply], cargo: { Fe: 6 } });
    expect(ready.blockReason).toBeUndefined();
    expect(readyDeliveries([ready])).toEqual([ready]);
    const [away] = buildDeliveryItems({ ...base, activeContracts: [supply] });
    expect(away.atDestination).toBe(false);
  });
});

describe('the due-delivery cue', () => {
  const base = createInitialGameState('contract-view-seed');
  const here = { ...base, gamePhase: 'STAR_SYSTEM_HUB' as const, currentLocationId: 'kepler' };
  const second: ActiveContract = {
    ...supply,
    id: 'job-sol-2',
    bidCredits: 100,
    depositCredits: 10,
  };

  it('pays the bid plus the returned deposit', () => {
    expect(contractPayout(supply)).toBe(220);
  });

  it('is absent when nothing can be handed in: nothing held, bound elsewhere, or short of cargo', () => {
    const none = vi.fn();
    expect(buildDueDeliveries(buildDeliveryItems(here), none)).toBeUndefined();
    expect(
      buildDueDeliveries(buildDeliveryItems({ ...base, activeContracts: [supply] }), none)
    ).toBeUndefined();
    const short = { ...here, activeContracts: [supply], cargo: { Fe: 1 } };
    expect(buildDueDeliveries(buildDeliveryItems(short), none)).toBeUndefined();
    expect(none).not.toHaveBeenCalled();
  });

  it('counts only the contracts that can be handed in and sums what they pay', () => {
    const items = buildDeliveryItems({
      ...here,
      activeContracts: [supply, second, { ...supply, id: 'job-away', destinationSystemId: 'sol' }],
      cargo: { Fe: 12 },
    });
    const due = buildDueDeliveries(items, vi.fn());
    expect(due).toMatchObject({ count: 2, payoutCredits: 220 + 110 });
  });

  it('completes every due contract, in order, and no other', () => {
    const complete = vi.fn();
    const items = buildDeliveryItems({
      ...here,
      activeContracts: [supply, { ...supply, id: 'job-away', destinationSystemId: 'sol' }, second],
      cargo: { Fe: 12 },
    });
    buildDueDeliveries(items, complete)?.onDeliver();
    expect(complete.mock.calls).toEqual([['job-sol-1'], ['job-sol-2']]);
  });
});

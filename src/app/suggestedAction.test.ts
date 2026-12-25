import { describe, expect, it, vi } from 'vitest';
import type { ObjectiveStripProps } from '@/components/elements/ObjectiveStrip';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { deliveryItem } from '@/test/deliveryItem';
import { nextObjective } from '@/playkit/autopilot/objective';
import { suggestedAction } from './suggestedAction';

const hub = (overrides: Partial<GameState> = {}): GameState => ({
  ...createInitialGameState('suggested-action-seed'),
  gamePhase: 'STAR_SYSTEM_HUB',
  ...overrides,
});

const strip = (over: Partial<ObjectiveStripProps> = {}): ObjectiveStripProps => ({
  title: 'Scan Aster I',
  detail: 'New: Fe',
  onPress: vi.fn(),
  ...over,
});

describe('suggestedAction', () => {
  it('turns a body to scan into its scan, not the strip tap', () => {
    const state = hub();
    const objective = nextObjective(state);
    expect(objective.kind).toBe('SCAN_BODY');
    const dispatch = vi.fn();
    const onPress = vi.fn();
    const suggestion = suggestedAction(state, strip({ onPress }), dispatch);
    expect(suggestion?.label).toBe('Scan Aster I');
    suggestion?.onPress();
    expect(onPress).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({
      type: 'START_OR_ADVANCE_SCAN',
      payload: { bodyId: objective.kind === 'SCAN_BODY' ? objective.bodyId : '' },
    });
  });

  it('offers nothing off the hub, and nothing without a strip', () => {
    expect(
      suggestedAction(hub({ gamePhase: 'SPACEPORT_MARKET' }), strip(), vi.fn())
    ).toBeUndefined();
    expect(suggestedAction(hub(), undefined, vi.fn())).toBeUndefined();
  });

  it('does what the strip does for any other step, and offers nothing for a plain note', () => {
    const scannedAll = hub({
      discoveredElementIds: Array.from({ length: 118 }, (_, index) => index + 1),
    });
    expect(nextObjective(scannedAll).kind).not.toBe('SCAN_BODY');
    const onPress = vi.fn();
    const suggestion = suggestedAction(scannedAll, strip({ title: 'Go to Sol', onPress }), vi.fn());
    expect(suggestion?.label).toBe('Go to Sol');
    suggestion?.onPress();
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(suggestedAction(scannedAll, strip({ onPress: undefined }), vi.fn())).toBeUndefined();
  });

  it('leaves a due delivery to the dock’s Deliver cue instead of a second button', () => {
    const state = hub();
    const objective = nextObjective(state);
    expect(objective.kind).toBe('SCAN_BODY');
    const delivering = {
      ...state,
      activeContracts: [
        {
          ...deliveryItem().contract,
          kind: 'passenger' as const,
          destinationSystemId: state.currentLocationId,
          remainingSeconds: null,
        },
      ],
    };
    expect(nextObjective(delivering).kind).toBe('COMPLETE_CONTRACT');
    expect(
      suggestedAction(delivering, strip({ title: 'Deliver your contract' }), vi.fn())
    ).toBeUndefined();
  });
});

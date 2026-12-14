import { useState, type ReactNode } from 'react';
import { TransitConfirmModal } from '@/components/elements/TransitConfirmModal';
import { buildTransitConfirmationViewModel } from '@/engine/transitConfirmation';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteSummary } from '@/engine/mapTypes';

/**
 * The departure gate: every human warp tap (Continue Route / Begin Transit from
 * the hub, the port or the Nav drawer) opens the confirmation modal first.
 * Abort dispatches nothing; confirming runs the real ENGAGE_WARP handler.
 */
export function useTransitConfirm(
  state: GameState,
  summary: RouteSummary,
  onEngageWarp: () => void
): { requestEngageWarp: () => void; transitConfirmModal: ReactNode } {
  const [open, setOpen] = useState(false);
  const firstLeg = summary.legs.at(0);
  const view = firstLeg ? buildTransitConfirmationViewModel(state, firstLeg) : null;
  return {
    requestEngageWarp: () => {
      if (firstLeg) setOpen(true);
    },
    transitConfirmModal:
      open && view ? (
        <TransitConfirmModal
          open
          view={view}
          onAbort={() => setOpen(false)}
          onConfirm={() => {
            setOpen(false);
            onEngageWarp();
          }}
        />
      ) : null,
  };
}

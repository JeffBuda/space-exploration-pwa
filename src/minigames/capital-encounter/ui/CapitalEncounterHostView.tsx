import { ActionButton } from '@/components/elements/ActionButton';
import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import type { CapitalEncounterConfig, CapitalEncounterSimState } from '../types';
import { aimedAt, ordersFor, turnReport } from './encounterView';
import { EnemyPanel } from './EnemyPanel';
import { PlayerPanel } from './PlayerPanel';
import type { CapitalEncounterControls } from './useCapitalEncounterControls';

/** Capital Encounter over the host's run: the enemy above, FIRE in the middle, your ship below. */
export function CapitalEncounterHostView({
  config,
  state,
  controls,
}: MinigameViewProps<CapitalEncounterConfig, CapitalEncounterSimState, CapitalEncounterControls>) {
  const orders = ordersFor(controls.draft, config, state);
  const resolving = controls.firedTurn === state.turn;
  return (
    <div className="flex flex-col gap-2 p-3">
      <EnemyPanel
        config={config}
        state={state}
        aimed={aimedAt(orders, state.ships[1])}
        onAim={(target) => {
          controls.set({ target });
        }}
      />
      <p aria-live="polite" className="min-h-8 text-xs text-muted-foreground">
        {turnReport(state)}
      </p>
      <ActionButton
        size="lg"
        className="w-full self-center"
        disabled={resolving}
        onClick={() => {
          controls.fire(orders, state.turn);
        }}
      >
        {resolving ? 'Resolving...' : 'FIRE'}
      </ActionButton>
      <PlayerPanel
        config={config}
        state={state}
        orders={orders}
        draft={controls.draft}
        onSet={controls.set}
      />
    </div>
  );
}

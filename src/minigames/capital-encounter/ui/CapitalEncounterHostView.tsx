import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import type { CapitalEncounterConfig, CapitalEncounterSimState } from '../types';
import { BattleLane } from './BattleLane';
import { EnemyZone } from './EnemyZone';
import { aimedAt, ordersFor, turnReport } from './encounterView';
import { FireDock, FIRE_DOCK_RESERVE } from './FireDock';
import { FleeButton } from './FleeButton';
import { LogTicker } from './LogTicker';
import { PlayerZone } from './PlayerZone';
import type { CapitalEncounterControls } from './useCapitalEncounterControls';

/** Capital Encounter over the host's run: the enemy's threat surface, the shared lane, your command card, FIRE at the bottom. */
export function CapitalEncounterHostView({
  config,
  state,
  controls,
}: MinigameViewProps<CapitalEncounterConfig, CapitalEncounterSimState, CapitalEncounterControls>) {
  const orders = ordersFor(controls.draft, config, state);
  const aimed = aimedAt(orders, state.ships[1]);
  return (
    <div className={`flex flex-col gap-2 px-3 pt-1 ${FIRE_DOCK_RESERVE}`}>
      <EnemyZone
        config={config}
        state={state}
        aimed={aimed}
        onAim={(target) => {
          controls.set({ target });
        }}
        utility={
          <FleeButton
            config={config}
            state={state}
            orders={orders}
            draft={controls.draft}
            onSet={controls.set}
          />
        }
      />
      <section
        aria-label="Combat lane"
        className="rounded-xl border border-border/60 bg-muted/20 px-1 pt-1"
      >
        <BattleLane config={config} state={state} orders={orders} aimed={aimed} />
        <LogTicker text={turnReport(state)} />
      </section>
      <PlayerZone
        config={config}
        state={state}
        orders={orders}
        draft={controls.draft}
        onSet={controls.set}
      />
      <FireDock
        resolving={controls.firedTurn === state.turn}
        onFire={() => {
          controls.fire(orders, state.turn);
        }}
      />
    </div>
  );
}

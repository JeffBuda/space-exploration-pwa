import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import { energizedNodes } from '../sim';
import type { SoldieringCircuitConfig, SoldieringCircuitSimState } from '../types';
import { EnergizedNodes } from './EnergizedNodes';
import { GateSwitches } from './GateSwitches';
import { RouteStatus } from './RouteStatus';
import type { SoldieringCircuitControls } from './useSoldieringCircuitControls';
import { WindowClock } from './WindowClock';

/** Soldiering over the host's run: the clock, the gate switches, the energized nodes and the verdict. */
export function SoldieringCircuitHostView({
  config,
  stage,
  state,
  controls,
}: MinigameViewProps<
  SoldieringCircuitConfig,
  SoldieringCircuitSimState,
  SoldieringCircuitControls
>) {
  return (
    <div className="flex flex-col gap-4 p-4">
      <WindowClock config={config} step={state.step} />
      <GateSwitches
        gates={config.activeGateIds}
        gateThrows={state.gateThrows}
        disabled={stage !== 'playing'}
        onToggle={controls.onToggleGate}
      />
      <EnergizedNodes nodes={energizedNodes(config.edges, state.gateThrows)} />
      <RouteStatus mode={state.mode} />
    </div>
  );
}

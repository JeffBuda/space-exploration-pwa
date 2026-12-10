import { MinigameBriefing } from '@/minigames/host/Briefing';
import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import type { CoreIgnitionConfig, CoreIgnitionSimState } from '../types';
import { OutcomeBanner } from './OutcomeBanner';
import { ReactorControls } from './ReactorControls';
import { ReactorGauges } from './ReactorGauges';
import { ReactorHeader } from './ReactorHeader';
import type { CoreIgnitionControls } from './useCoreIgnitionControls';

type CoreIgnitionViewProps = MinigameViewProps<
  CoreIgnitionConfig,
  CoreIgnitionSimState,
  CoreIgnitionControls
>;

/** Core Ignition over the host's run: the briefing, then the reactor readouts and controls. */
export function CoreIgnitionHostView({
  config,
  stage,
  onStart,
  state,
  controls,
}: CoreIgnitionViewProps) {
  if (stage === 'ready') {
    return (
      <MinigameBriefing startLabel="Start Ignition" onStart={onStart}>
        <p className="max-w-xs text-sm text-foreground">
          Hold the reactor in its ignition band until it has banked the burn target inside the
          window. A breach or a quench ends the run early.
        </p>
      </MinigameBriefing>
    );
  }
  return (
    <section aria-label="Core Ignition Reactor Trim" className="flex flex-col gap-3 p-3">
      <ReactorHeader config={config} state={state} />
      <ReactorGauges gauges={state.gauges} />
      <OutcomeBanner mode={state.mode} />
      <ReactorControls disabled={stage !== 'playing'} onControl={controls.onControl} />
    </section>
  );
}

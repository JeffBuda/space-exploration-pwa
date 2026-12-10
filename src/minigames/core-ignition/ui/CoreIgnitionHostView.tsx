import { MinigameBriefing } from '@/minigames/host/Briefing';
import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import type { CoreIgnitionConfig, CoreIgnitionSimState } from '../types';
import { OutcomeBanner } from './OutcomeBanner';
import { ReactorControls } from './ReactorControls';
import { ReactorCoreVisual } from './ReactorCoreVisual';
import { ReactorGauges } from './ReactorGauges';
import { ReactorHeader } from './ReactorHeader';
import type { CoreIgnitionControls } from './useCoreIgnitionControls';

type CoreIgnitionViewProps = MinigameViewProps<
  CoreIgnitionConfig,
  CoreIgnitionSimState,
  CoreIgnitionControls
>;

/** Core Ignition over the host's run: the briefing, then the reactor readouts and controls.
 * The ready-state briefing is contained inside this relative section (like the lander's briefing
 * inside its canvas) so the action dock below stays reachable while the run is unstarted.
 */
export function CoreIgnitionHostView({
  config,
  stage,
  onStart,
  state,
  controls,
}: CoreIgnitionViewProps) {
  return (
    <section
      aria-label="Core Ignition Reactor Trim"
      className="relative flex min-h-[44dvh] flex-col gap-3 p-3"
    >
      {stage === 'ready' ? (
        <MinigameBriefing startLabel="Start Ignition" onStart={onStart}>
          <p className="max-w-xs text-sm text-foreground">
            Hold the reactor in its ignition band until it has banked the burn target inside the
            window. A breach or a quench ends the run early.
          </p>
        </MinigameBriefing>
      ) : (
        <>
          <ReactorHeader state={state} />
          <ReactorCoreVisual config={config} state={state} />
          <ReactorGauges gauges={state.gauges} />
          <OutcomeBanner config={config} state={state} />
          <ReactorControls disabled={stage !== 'playing'} onControl={controls.onControl} />
        </>
      )}
    </section>
  );
}

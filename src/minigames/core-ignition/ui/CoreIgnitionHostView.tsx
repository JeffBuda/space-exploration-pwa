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

/** Core Ignition in play: the reactor readouts (with the window countdown) and its controls. */
export function CoreIgnitionHostView({ config, stage, state, controls }: CoreIgnitionViewProps) {
  return (
    <section
      aria-label="Core Ignition Reactor Trim"
      className="relative flex min-h-[44dvh] flex-col gap-3 p-3"
    >
      <ReactorHeader state={state} config={config} />
      <ReactorCoreVisual config={config} state={state} />
      <ReactorGauges gauges={state.gauges} config={config} />
      <OutcomeBanner config={config} state={state} />
      <ReactorControls disabled={stage !== 'playing'} onControl={controls.onControl} />
    </section>
  );
}

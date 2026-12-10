import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { MinigameStage } from '@/minigames/host/hostTypes';
import type { HaxrConfig, HaxrSimState } from '../types';
import { CipherSlots } from './CipherSlots';
import { HaxrBriefing } from './HaxrBriefing';
import { HaxrKeypad } from './HaxrKeypad';
import { HaxrTelemetry } from './HaxrTelemetry';
import {
  announcement,
  clockBadge,
  crackedPercent,
  slotHeading,
  slotViews,
  timeLeftPercent,
} from './haxrView';

export interface PasswordHaxrScreenProps {
  readonly config: HaxrConfig;
  readonly state: HaxrSimState;
  readonly stage: MinigameStage;
  readonly onStart: () => void;
  readonly onGuess: (letter: number) => void;
}

function SlotPanel({ config, state }: Pick<PasswordHaxrScreenProps, 'config' | 'state'>) {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-3">
      <div className="flex items-center justify-between text-label text-muted-foreground">
        <span>{slotHeading(state)}</span>
        <span className="font-mono tabular-nums">Misses {state.misses}</span>
      </div>
      <CipherSlots slots={slotViews(config, state, reduceMotion)} />
      <p role="status" className="min-h-5 text-center text-xs font-medium text-muted-foreground">
        {announcement(state)}
      </p>
    </div>
  );
}

/** The Password Haxr screen: telemetry, the cipher slots, the keypad and, before the clock starts, the briefing. */
export function PasswordHaxrScreen({
  config,
  state,
  stage,
  onStart,
  onGuess,
}: PasswordHaxrScreenProps) {
  return (
    <section
      aria-label="Password Haxr cipher breach"
      className="relative mx-auto flex w-full max-w-[360px] flex-col gap-3 p-4"
    >
      <HaxrTelemetry
        badge={clockBadge(config, state)}
        timePercent={timeLeftPercent(config, state)}
        cracked={state.cursor}
        crackedPercent={crackedPercent(state)}
      />
      <SlotPanel config={config} state={state} />
      <HaxrKeypad tried={state.tried} disabled={stage !== 'playing'} onGuess={onGuess} />
      {stage === 'ready' ? <HaxrBriefing config={config} onStart={onStart} /> : null}
    </section>
  );
}

import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { CONTROL_ORDER } from '../constants';
import type { ReactorControlId } from '../types';
import { CONTROL_COPY } from './reactorView';

export interface ReactorControlsProps {
  readonly disabled: boolean;
  readonly onControl: (control: ReactorControlId) => void;
}

interface ControlButtonProps {
  readonly control: ReactorControlId;
  readonly disabled: boolean;
  readonly onControl: (control: ReactorControlId) => void;
}

function ControlButton({ control, disabled, onControl }: ControlButtonProps) {
  const copy = CONTROL_COPY[control];
  return (
    <ActionButton
      type="button"
      variant="secondary"
      disabled={disabled}
      onClick={() => {
        onControl(control);
      }}
      className="h-auto flex-col items-start justify-center gap-1.5 px-3 py-2 text-left"
    >
      <span className="flex w-full items-center justify-between gap-1">
        <span className="text-xs font-bold text-foreground">{copy.name}</span>
        <StatusBadge tone={copy.chipTone} compact>
          {copy.chip}
        </StatusBadge>
      </span>
      <span className="font-mono text-[11px] font-normal text-muted-foreground">{copy.effect}</span>
    </ActionButton>
  );
}

/** The four reactor actuators; each names the gauges it moves. */
export function ReactorControls({ disabled, onControl }: ReactorControlsProps) {
  return (
    <section aria-label="Actuators" className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-label font-semibold tracking-wider text-muted-foreground uppercase">
        <span>Actuators (tap)</span>
        <span>4-axis coupled</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {CONTROL_ORDER.map((control) => (
          <ControlButton
            key={control}
            control={control}
            disabled={disabled}
            onControl={onControl}
          />
        ))}
      </div>
    </section>
  );
}

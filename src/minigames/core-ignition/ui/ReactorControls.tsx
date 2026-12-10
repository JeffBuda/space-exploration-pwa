import { ActionButton } from '@/components/elements/ActionButton';
import { CONTROL_ORDER } from '../constants';
import type { ReactorControlId } from '../types';
import { CONTROL_COPY } from './reactorView';

export interface ReactorControlsProps {
  readonly disabled: boolean;
  readonly onControl: (control: ReactorControlId) => void;
}

/** The four reactor controls; each names the gauges it moves. */
export function ReactorControls({ disabled, onControl }: ReactorControlsProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {CONTROL_ORDER.map((control) => (
        <ActionButton
          key={control}
          type="button"
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            onControl(control);
          }}
          className="h-auto flex-col items-start justify-center px-3 py-2 text-left"
        >
          <span className="text-xs font-bold text-foreground">{CONTROL_COPY[control].name}</span>
          <span className="text-[11px] font-normal text-muted-foreground">
            {CONTROL_COPY[control].effect}
          </span>
        </ActionButton>
      ))}
    </div>
  );
}

import { useId } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { snapToStep } from '@/lib/snapToStep';
import { ActionButton } from './ActionButton';

export type SliderTone = 'primary' | 'success' | 'warning' | 'danger';

export interface ElementalSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (next: number) => void;
  unit?: string;
  tone?: SliderTone;
  disabled?: boolean;
  /** Adds − / + buttons that move the value one step, for precise taps on a touch screen. */
  stepButtons?: boolean;
  className?: string;
}

const TONE_ACCENT: Record<SliderTone, string> = {
  primary: 'accent-primary',
  success: 'accent-success',
  warning: 'accent-warning',
  danger: 'accent-danger',
};

interface StepButtonProps {
  direction: -1 | 1;
  label: string;
  disabled: boolean;
  onStep: (direction: -1 | 1) => void;
}

function StepButton({ direction, label, disabled, onStep }: StepButtonProps) {
  const Icon = direction < 0 ? Minus : Plus;
  return (
    <ActionButton
      variant="outline"
      size="icon"
      disabled={disabled}
      aria-label={`${direction < 0 ? 'Decrease' : 'Increase'} ${label}`}
      onClick={() => {
        onStep(direction);
      }}
    >
      <Icon className="h-4 w-4" />
    </ActionButton>
  );
}

/**
 * ElementalSlider — a labelled range control with a live readout, min/max captions and
 * optional step buttons. Values are clamped and snapped to `step` before `onChange` fires.
 */
export function ElementalSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  unit = '',
  tone = 'primary',
  disabled = false,
  stepButtons = false,
  className,
}: ElementalSliderProps) {
  const id = useId();
  const readout = `${value}${unit ? ` ${unit}` : ''}`;
  const emit = (raw: number) => {
    onChange(snapToStep(raw, min, max, step));
  };
  const stepBy = (direction: -1 | 1) => {
    emit(value + direction * step);
  };

  return (
    <div className={cn('space-y-1 rounded-lg border border-border bg-card p-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-label text-muted-foreground uppercase">
          {label}
        </Label>
        <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
          {readout}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {stepButtons ? (
          <StepButton direction={-1} label={label} disabled={disabled} onStep={stepBy} />
        ) : null}
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={readout}
          onChange={(event) => {
            emit(event.target.valueAsNumber);
          }}
          className={cn(
            'h-11 min-h-[44px] w-full cursor-pointer touch-pan-y disabled:cursor-not-allowed disabled:opacity-50',
            TONE_ACCENT[tone]
          )}
        />
        {stepButtons ? (
          <StepButton direction={1} label={label} disabled={disabled} onStep={stepBy} />
        ) : null}
      </div>
      <div className="flex justify-between font-mono text-label text-muted-foreground">
        <span>{`${min}${unit ? ` ${unit}` : ''}`}</span>
        <span>{`${max}${unit ? ` ${unit}` : ''}`}</span>
      </div>
    </div>
  );
}

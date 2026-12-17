import { type ChangeEvent, type ReactNode, useId } from 'react';
import { ActionButton } from './ActionButton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  label?: string;
  disabled?: boolean;
  maxButtonLabel?: string;
  className?: string;
}

function StepperButton({
  disabled,
  label,
  onClick,
  children,
}: {
  disabled: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <ActionButton
      variant="outline"
      size="icon"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
    >
      <span className="text-lg">{children}</span>
    </ActionButton>
  );
}

/** Text button: a standard (non-icon) ActionButton so the label keeps its normal size and never overflows a square. */
function StepperMaxButton({
  disabled,
  label,
  onClick,
}: {
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <ActionButton variant="outline" size="sm" onClick={onClick} disabled={disabled}>
      {label}
    </ActionButton>
  );
}

function StepperInput({
  value,
  onChange,
  disabled,
  ariaLabel,
  inputId,
}: {
  value: number;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  disabled: boolean;
  ariaLabel?: string;
  inputId?: string;
}) {
  return (
    <Input
      type="number"
      value={value}
      onChange={onChange}
      disabled={disabled}
      inputMode="numeric"
      className="min-h-[44px] w-20 text-center font-mono text-sm"
      aria-label={ariaLabel}
      id={inputId}
    />
  );
}

function StepperButtons({
  value,
  min,
  max,
  disabled,
  maxButtonLabel,
  onDecrement,
  onIncrement,
  onSetMax,
  onInputChange,
  ariaLabel,
  inputId,
}: {
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  maxButtonLabel?: string;
  onDecrement: () => void;
  onIncrement: () => void;
  onSetMax: () => void;
  onInputChange: (e: ChangeEvent<HTMLInputElement>) => void;
  ariaLabel?: string;
  inputId?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <StepperButton disabled={disabled || value <= min} label="Decrement" onClick={onDecrement}>
        -
      </StepperButton>
      <StepperInput
        value={value}
        onChange={onInputChange}
        disabled={disabled}
        ariaLabel={ariaLabel}
        inputId={inputId}
      />
      <StepperButton disabled={disabled || value >= max} label="Increment" onClick={onIncrement}>
        +
      </StepperButton>
      {maxButtonLabel ? (
        <StepperMaxButton
          disabled={disabled || value === max}
          label={maxButtonLabel}
          onClick={onSetMax}
        />
      ) : null}
    </div>
  );
}

/** Numeric stepper with - / + / Max buttons. Fully controlled. */
export function Stepper({
  value: v,
  min = 0,
  max = 100,
  onChange,
  label,
  disabled = false,
  maxButtonLabel = 'Max',
  className,
}: StepperProps) {
  const inputId = useId();
  const commit = (newValue: number) => {
    const c = Math.max(min, Math.min(max, Math.floor(newValue)));
    onChange(c);
  };
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label ? (
        <Label htmlFor={inputId} className="text-xs text-muted-foreground">
          {label}
        </Label>
      ) : null}
      <StepperButtons
        value={v}
        min={min}
        max={max}
        disabled={disabled}
        maxButtonLabel={maxButtonLabel}
        onDecrement={() => commit(v - 1)}
        onIncrement={() => commit(v + 1)}
        onSetMax={() => commit(max)}
        onInputChange={(e) => commit(Number.parseInt(e.target.value, 10) || min)}
        ariaLabel={label}
        inputId={inputId}
      />
    </div>
  );
}

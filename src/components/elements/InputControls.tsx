import { type ChangeEvent, type ReactNode, useId } from 'react';
import { ActionButton } from './ActionButton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';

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
        <StepperButton
          disabled={disabled || value === max}
          label={maxButtonLabel}
          onClick={onSetMax}
        >
          {maxButtonLabel}
        </StepperButton>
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
        onInputChange={(e) => commit(parseInt(e.target.value, 10) || min)}
        ariaLabel={label}
        inputId={inputId}
      />
    </div>
  );
}

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
  /** Extra classes merged onto the Switch root (e.g. `min-h-[44px]` for the 44px touch-target floor). */
  switchClassName?: string;
  /** Explicit `aria-checked`; defaults to `checked`. */
  ariaChecked?: boolean;
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
  className,
  switchClassName,
  ariaChecked = checked,
}: ToggleSwitchProps) {
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      {label ? <span className="text-sm font-medium text-foreground">{label}</span> : null}
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-label={label}
        aria-checked={ariaChecked}
        className={cn(
          'data-[state=checked]:bg-primary data-[state=unchecked]:bg-input',
          switchClassName
        )}
      />
    </div>
  );
}

export interface PillGroupProps {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  className?: string;
  /** Extra classes for every pill (e.g. a minimum width for short labels). */
  itemClassName?: string;
}

/** Filter/mode selector pills using ToggleGroup. */
export function PillGroup({
  value,
  onChange,
  options,
  disabled = false,
  className,
  itemClassName,
}: PillGroupProps) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      className={cn('flex flex-wrap gap-2', className)}
    >
      {options.map((opt) => (
        <ToggleGroupItem
          key={opt.value}
          value={opt.value}
          disabled={disabled}
          className={cn('min-h-[44px] px-3 py-1.5', itemClassName)}
        >
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  /** Accessible name when there is no visible label. */
  ariaLabel?: string;
  /** Native input type; `text` suits free-text entry such as the Co-Pilot chat. @default 'search' */
  type?: 'search' | 'text';
  /** Extra classes merged onto the `<input>` itself (e.g. `min-h-[44px]`). */
  inputClassName?: string;
  /** Fired when the input loses focus (e.g. the iOS keyboard is dismissed). */
  onBlur?: () => void;
}

/** Text/search field with optional clear button. */
export function SearchField({
  value,
  onChange,
  placeholder,
  disabled = false,
  clearable = true,
  className,
  ariaLabel,
  type = 'search',
  inputClassName,
  onBlur,
}: SearchFieldProps) {
  return (
    <div className={cn('relative flex items-center gap-2', className)}>
      <Input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn('flex-1', clearable && 'pr-10', inputClassName)}
      />
      {clearable && value && !disabled ? (
        <ActionButton
          variant="ghost"
          size="icon"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 -translate-y-1/2"
        >
          <X className="h-4 w-4" />
        </ActionButton>
      ) : null}
    </div>
  );
}

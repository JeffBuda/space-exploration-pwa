import { useState, type ChangeEvent, type ReactNode } from 'react';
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
  localValue,
  handleInput,
  disabled,
  ariaLabel,
}: {
  localValue: number;
  handleInput: (e: ChangeEvent<HTMLInputElement>) => void;
  disabled: boolean;
  ariaLabel?: string;
}) {
  return (
    <Input
      type="number"
      value={localValue}
      onChange={handleInput}
      disabled={disabled}
      inputMode="numeric"
      className="min-h-[44px] w-20 text-center font-mono text-sm"
      aria-label={ariaLabel}
    />
  );
}

function StepperButtons({
  localValue,
  min,
  max,
  disabled,
  maxButtonLabel,
  handleDecrement,
  handleIncrement,
  handleSetMax,
  handleInput,
  ariaLabel,
}: {
  localValue: number;
  min: number;
  max: number;
  disabled: boolean;
  maxButtonLabel?: string;
  handleDecrement: () => void;
  handleIncrement: () => void;
  handleSetMax: () => void;
  handleInput: (e: ChangeEvent<HTMLInputElement>) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <StepperButton
        disabled={disabled || localValue <= min}
        label="Decrement"
        onClick={handleDecrement}
      >
        -
      </StepperButton>
      <StepperInput
        localValue={localValue}
        handleInput={handleInput}
        disabled={disabled}
        ariaLabel={ariaLabel}
      />
      <StepperButton
        disabled={disabled || localValue >= max}
        label="Increment"
        onClick={handleIncrement}
      >
        +
      </StepperButton>
      {maxButtonLabel ? (
        <StepperButton
          disabled={disabled || localValue === max}
          label={maxButtonLabel}
          onClick={handleSetMax}
        >
          {maxButtonLabel}
        </StepperButton>
      ) : null}
    </div>
  );
}

function StepperControls({
  localValue,
  setLocalValue,
  min,
  max,
  disabled,
  maxButtonLabel,
  onChange,
  ariaLabel,
}: {
  localValue: number;
  setLocalValue: (v: number) => void;
  min: number;
  max: number;
  disabled: boolean;
  maxButtonLabel?: string;
  onChange: (v: number) => void;
  ariaLabel?: string;
}) {
  const commit = (v: number) => {
    const c = Math.max(min, Math.min(max, Math.floor(v)));
    setLocalValue(c);
    onChange(c);
  };
  return (
    <StepperButtons
      localValue={localValue}
      min={min}
      max={max}
      disabled={disabled}
      maxButtonLabel={maxButtonLabel}
      handleDecrement={() => commit(localValue - 1)}
      handleIncrement={() => commit(localValue + 1)}
      handleSetMax={() => commit(max)}
      handleInput={(e) => commit(parseInt(e.target.value, 10) || min)}
      ariaLabel={ariaLabel}
    />
  );
}

/** Numeric stepper with - / + / Max buttons. */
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
  const [localValue, setLocalValue] = useState(v);
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label ? <Label className="text-xs text-muted-foreground">{label}</Label> : null}
      <StepperControls
        localValue={localValue}
        setLocalValue={setLocalValue}
        min={min}
        max={max}
        disabled={disabled}
        maxButtonLabel={maxButtonLabel}
        onChange={onChange}
        ariaLabel={label}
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
}

/** Text/search field with optional clear button. */
export function SearchField({
  value,
  onChange,
  placeholder,
  disabled = false,
  clearable = true,
  className,
}: SearchFieldProps) {
  return (
    <div className={cn('relative flex items-center gap-2', className)}>
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={cn('flex-1', clearable && 'pr-10')}
      />
      {clearable && value && !disabled ? (
        <ActionButton
          variant="ghost"
          size="icon"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2"
        >
          <X className="h-4 w-4" />
        </ActionButton>
      ) : null}
    </div>
  );
}

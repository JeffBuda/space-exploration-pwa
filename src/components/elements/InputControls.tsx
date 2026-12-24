import type { InputHTMLAttributes } from 'react';
import { ActionButton } from './ActionButton';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';

export { SelectField, type SelectFieldProps } from './SelectField';
export { TextArea, type TextAreaProps } from './TextArea';
export { FileInput, type FileInputProps } from './FileInput';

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
  /** Accessible name for the group when no visible label names it. */
  ariaLabel?: string;
}

/** Filter/mode selector pills using ToggleGroup. */
export function PillGroup({
  value,
  onChange,
  options,
  disabled = false,
  className,
  itemClassName,
  ariaLabel,
}: PillGroupProps) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      aria-label={ariaLabel}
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
  /** Native input type; `text` suits free-text entry such as the StarBot chat. @default 'search' */
  type?: 'search' | 'text';
  /** Extra classes merged onto the `<input>` itself (e.g. `min-h-[44px]`). */
  inputClassName?: string;
  /** Fired when the input loses focus (e.g. the iOS keyboard is dismissed). */
  onBlur?: () => void;
  /** Extra native-input attributes (soft-keyboard hints like `enterKeyHint="send"`). */
  inputProps?: Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'value' | 'onChange' | 'type' | 'placeholder' | 'disabled' | 'aria-label' | 'className'
  >;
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
  inputProps,
}: SearchFieldProps) {
  return (
    <div className={cn('relative flex items-center gap-2', className)}>
      <Input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        {...inputProps}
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

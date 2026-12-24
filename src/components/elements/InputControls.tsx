import { ActionButton, type ActionButtonProps } from './ActionButton';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';

export { SelectField, type SelectFieldProps } from './SelectField';
import { useRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';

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

export interface TextAreaProps {
  value: string;
  /** Makes the text editable; called with the new text on every edit. Omit for a read-only readout. */
  onChange?: (value: string) => void;
  /** Accessible name when there is no visible label. */
  ariaLabel?: string;
  /** Overrides the default: an editable area (one with `onChange`) is read-only only when this is true. */
  readOnly?: boolean;
  rows?: number;
  className?: string;
  /** Extra classes merged onto the `<textarea>` itself. */
  textareaClassName?: string;
  /** Extra native-textarea attributes (e.g. `spellCheck`, `autoCapitalize` for code). */
  textareaProps?: Omit<
    TextareaHTMLAttributes<HTMLTextAreaElement>,
    'value' | 'onChange' | 'readOnly' | 'rows' | 'aria-label' | 'className'
  >;
}

/** Multi-line text: editable with `onChange`, otherwise a selectable read-only readout. */
export function TextArea({
  value,
  onChange,
  ariaLabel,
  readOnly = onChange === undefined,
  rows = 6,
  className,
  textareaClassName,
  textareaProps,
}: TextAreaProps) {
  return (
    <Textarea
      {...textareaProps}
      value={value}
      onChange={onChange === undefined ? undefined : (event) => onChange(event.target.value)}
      readOnly={readOnly}
      rows={rows}
      aria-label={ariaLabel}
      className={cn('text-base xl:text-sm', className, textareaClassName)}
    />
  );
}

export interface FileInputProps {
  /** Called with the selected File when the user picks one. */
  onChange: (file: File) => void;
  /** Accept attribute for the file input (e.g. '.json', 'application/json'). */
  accept?: string;
  /** Disable the trigger button and file selection. */
  disabled?: boolean;
  /** Label for the trigger ActionButton. */
  triggerLabel?: string;
  /** Variant for the trigger ActionButton. */
  triggerVariant?: ActionButtonProps['variant'];
  /** Fired when the trigger button is clicked (before file dialog opens). */
  onTriggerClick?: () => void;
  /** Extra classes for the trigger ActionButton. */
  triggerClassName?: string;
}

/**
 * FileInput — elemental file picker that composes an ActionButton trigger
 * with a hidden native file input. Clicking the button opens the file dialog;
 * on selection, onChange receives the File and the input value is reset so
 * re-selecting the same file again fires onChange.
 */
export function FileInput({
  onChange,
  accept,
  disabled = false,
  triggerLabel = 'Choose File',
  triggerVariant = 'outline',
  onTriggerClick,
  triggerClassName,
}: FileInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleTriggerClick = (): void => {
    onTriggerClick?.();
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (file) {
      onChange(file);
      // Reset so selecting the same file again fires onChange
      e.currentTarget.value = '';
    }
  };

  return (
    <div className="flex items-center gap-2">
      <ActionButton
        variant={triggerVariant}
        onClick={handleTriggerClick}
        disabled={disabled}
        className={cn('min-h-[44px]', triggerClassName)}
      >
        {triggerLabel}
      </ActionButton>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={handleFileChange}
        disabled={disabled}
      />
    </div>
  );
}

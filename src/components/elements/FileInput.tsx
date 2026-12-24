import { useRef } from 'react';
import { ActionButton, type ActionButtonProps } from './ActionButton';
import { cn } from '@/lib/utils';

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

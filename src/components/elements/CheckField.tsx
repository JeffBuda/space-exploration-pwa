import { useId } from 'react';
import { cn } from '@/lib/utils';

export interface CheckFieldProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

/**
 * CheckField — a labelled checkbox with a 44px touch row. The whole row is the click target, so a
 * tap on the label toggles it as well as a tap on the box.
 */
export function CheckField({
  checked,
  onChange,
  label,
  disabled = false,
  className,
}: CheckFieldProps) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex min-h-[44px] cursor-pointer items-center gap-3 text-sm font-medium text-foreground',
        disabled && 'cursor-not-allowed opacity-50',
        className
      )}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className="h-5 w-5 shrink-0 accent-primary"
      />
      <span>{label}</span>
    </label>
  );
}

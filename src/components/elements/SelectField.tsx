import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectFieldProps {
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
  className?: string;
  /** Extra classes merged onto the native `<select>` itself. */
  selectClassName?: string;
  /** Accessible name for the select when no visible label names it. */
  ariaLabel?: string;
}

/** Themed native select: one-of-many choice with a 44px touch target and a chevron affordance. */
export function SelectField({
  value,
  onChange,
  options,
  disabled = false,
  className,
  selectClassName,
  ariaLabel,
}: SelectFieldProps) {
  return (
    <div className={cn('relative', className)}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          'min-h-[44px] w-full appearance-none rounded-md border border-input bg-background px-3 py-1 pr-10 text-sm text-foreground ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50',
          selectClassName
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

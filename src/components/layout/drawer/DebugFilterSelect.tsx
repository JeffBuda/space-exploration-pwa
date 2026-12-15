import { SelectField } from '@/components/elements/InputControls';
import { DEBUG_LOG_FILTER_OPTIONS, type DebugLogFilter } from '@/lib/debugLog';

export interface DebugFilterSelectProps {
  readonly filter: DebugLogFilter;
  readonly onChange: (filter: DebugLogFilter) => void;
  /** Extra classes on the select wrapper (e.g. `min-w-0 flex-1` in the Log filter row). */
  readonly className?: string;
}

/** The Debug subtype select: All logs, Render (viewport/keyboard), Voice API, or StarBot lines. */
export function DebugFilterSelect({ filter, onChange, className }: DebugFilterSelectProps) {
  const handleChange = (next: string): void => {
    const option = DEBUG_LOG_FILTER_OPTIONS.find((candidate) => candidate.value === next);
    if (option) onChange(option.value);
  };
  return (
    <SelectField
      ariaLabel="Filter debug logs by category"
      value={filter}
      onChange={handleChange}
      options={DEBUG_LOG_FILTER_OPTIONS}
      className={className}
    />
  );
}

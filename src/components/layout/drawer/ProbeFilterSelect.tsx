import { SelectField } from '@/components/elements/InputControls';

/** The value that shows every probe's lines. */
export const ALL_PROBES = 'all';

export interface ProbeFilterSelectProps {
  /** The explorer names that have Log lines, in the order to list them. */
  readonly names: readonly string[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Extra classes on the select wrapper (e.g. `min-w-0 flex-1` in the Log filter row). */
  readonly className?: string;
}

/** The Probe subtype select: All probes, or one probe by its explorer name. */
export function ProbeFilterSelect({ names, value, onChange, className }: ProbeFilterSelectProps) {
  return (
    <SelectField
      ariaLabel="Filter probe logs by probe"
      value={value}
      onChange={onChange}
      options={[
        { value: ALL_PROBES, label: 'All probes' },
        ...names.map((name) => ({ value: name, label: name })),
      ]}
      className={className}
    />
  );
}

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { SelectField } from './SelectField';

export interface LogFilterOption {
  readonly value: string;
  readonly label: string;
}

export interface LogViewerProps {
  readonly filter: string;
  readonly onFilterChange: (value: string) => void;
  readonly options: readonly LogFilterOption[];
  /** Heading above the filter row; `null` when the surrounding pane already titles the log. */
  readonly heading?: string | null;
  /** Controls after the filter dropdown, such as a sub-filter or a Copy button. */
  readonly toolbar?: ReactNode;
  readonly className?: string;
  /** The log lines for the chosen filter. */
  readonly children: ReactNode;
}

/** The Log frame shared by the Comms Log tab and the PyBot IDE: a type-filter dropdown over a body. */
export function LogViewer({
  filter,
  onFilterChange,
  options,
  heading = 'Log',
  toolbar,
  className,
  children,
}: LogViewerProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {heading === null ? null : (
        <p className="text-xs font-medium text-secondary-foreground">{heading}</p>
      )}
      <div className="flex items-center gap-2">
        <SelectField
          ariaLabel="Filter by type"
          value={filter}
          onChange={onFilterChange}
          options={options}
          className="min-w-0 flex-1"
        />
        {toolbar}
      </div>
      {children}
    </div>
  );
}

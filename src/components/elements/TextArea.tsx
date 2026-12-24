import { type TextareaHTMLAttributes } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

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

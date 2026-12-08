import { ConfirmAction, type ConfirmActionProps } from '@/components/elements/ConfirmAction';
import { noop } from '@/lib/noop';

export interface NewRunConfirmProps extends Pick<ConfirmActionProps, 'variant' | 'className'> {
  /** Trigger label; defaults to `Start New Run…`. */
  label?: string;
  onConfirm?: () => void;
}

/** The one confirmed "erase this save and start over" action (Victory dock, Game tab). */
export function NewRunConfirm({
  label = 'Start New Run…',
  variant,
  className,
  onConfirm = noop,
}: NewRunConfirmProps) {
  return (
    <ConfirmAction
      label={label}
      variant={variant}
      className={className}
      tone="danger"
      title="Start a new run?"
      description="This erases your current save and starts a new galaxy."
      confirmLabel="Erase & start new run"
      onConfirm={onConfirm}
    />
  );
}

import { ConfirmAction, type ConfirmActionProps } from '@/components/elements/ConfirmAction';
import { CopyTextButton } from '@/components/layout/drawer/CopyTextButton';
import { noop } from '@/lib/noop';

export interface NewRunConfirmProps extends Pick<ConfirmActionProps, 'variant' | 'className'> {
  /** Trigger label; defaults to `Start New Run…`. */
  label?: string;
  /** Current run seed; when given, the confirmation offers to copy it before the erase. */
  seed?: string;
  onConfirm?: () => void;
}

function SeedCopyRow({ seed }: { seed: string }) {
  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <p className="flex items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">Current seed</span>
        <span className="font-mono font-bold text-foreground">{seed}</span>
      </p>
      <CopyTextButton label="Copy seed" getText={() => seed} className="w-full" />
    </div>
  );
}

/** The one confirmed "erase this save and start over" action (Victory dock, Game tab). */
export function NewRunConfirm({
  label = 'Start New Run…',
  variant,
  className,
  seed,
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
    >
      {seed ? <SeedCopyRow seed={seed} /> : null}
    </ConfirmAction>
  );
}

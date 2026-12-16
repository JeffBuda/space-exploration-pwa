import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ModalSheet } from '@/components/elements/ModalSheet';

export interface ConfirmActionProps {
  /** Trigger button label. */
  label: string;
  /** Greys the trigger out; its reason belongs in the caller's own text beside it. */
  disabled?: boolean;
  /** Accessible name for the trigger when `label` alone is not enough. */
  ariaLabel?: string;
  /** Trigger button variant. */
  variant?: ComponentProps<typeof ActionButton>['variant'];
  /** Extra classes for the trigger button. */
  className?: string;
  /** Confirmation sheet title. */
  title: string;
  /** Confirmation sheet body: what will happen. */
  description: string;
  /** Label of the sheet's confirming button. */
  confirmLabel: string;
  /** `danger` flags the sheet as irreversible; `default` is a plain confirmation. */
  tone?: 'danger' | 'default';
  /** Extra sheet content under the warning (e.g. a copyable seed row). */
  children?: ReactNode;
  onConfirm: () => void;
}

/**
 * ConfirmAction — a trigger button that asks "are you sure?" before running a
 * destructive action. Owns the open/closed state so every call site needs two
 * deliberate taps (trigger, then confirm) and Cancel / Esc / the close icon do nothing.
 */
export function ConfirmAction({
  label,
  disabled,
  ariaLabel,
  variant = 'ghost',
  className,
  title,
  description,
  confirmLabel,
  tone = 'default',
  children,
  onConfirm,
}: ConfirmActionProps) {
  const [open, setOpen] = useState(false);
  const handleConfirm = () => {
    setOpen(false);
    onConfirm();
  };
  return (
    <>
      <ActionButton
        variant={variant}
        className={className}
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={() => {
          setOpen(true);
        }}
      >
        {label}
      </ActionButton>
      {open ? (
        <ModalSheet
          open
          explicitDismiss
          onOpenChange={setOpen}
          title={title}
          description={description}
          primaryActionLabel={confirmLabel}
          onPrimaryAction={handleConfirm}
          secondaryActionLabel="Cancel"
          onSecondaryAction={() => {
            setOpen(false);
          }}
        >
          {tone === 'danger' ? (
            <p className="text-xs text-destructive">This cannot be undone.</p>
          ) : null}
          {children}
        </ModalSheet>
      ) : null}
    </>
  );
}

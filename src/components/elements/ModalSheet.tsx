import type * as React from 'react';
import {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface ModalSheetProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  description?: string;
  children?: React.ReactNode;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  primaryActionDisabled?: boolean;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  explicitDismiss?: boolean;
  /** Set false for sheets whose content owns its actions (no Confirm/Cancel footer). */
  footerActions?: boolean;
  /**
   * `takeover` fills the screen (a reveal moment); `sheet` docks to the bottom edge (a report);
   * `centered` floats mid-screen with a phone gutter (a report that must stay clear of iOS toolbars).
   */
  variant?: 'dialog' | 'takeover' | 'sheet' | 'centered';
  className?: string;
}

const VARIANT_CLASSES = {
  dialog: 'top-1/2 left-1/2 max-h-[90vh] max-w-md -translate-x-1/2 -translate-y-1/2',
  // Bottom padding clears the home indicator via --sab (BT-11 safe-area contract).
  sheet:
    'inset-x-0 top-auto bottom-0 max-h-[85dvh] max-w-none translate-x-0 translate-y-0 rounded-t-2xl pb-[calc(1.5rem_+_var(--sab))]',
  takeover:
    'inset-0 flex h-dvh max-h-none max-w-none flex-col translate-x-0 translate-y-0 px-6 py-[max(2rem,var(--sat))] pb-[calc(2rem_+_var(--sab))]',
  centered:
    'top-1/2 left-1/2 max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl',
} as const;

function ModalHeader({
  title,
  description,
  centered,
}: {
  title?: string;
  description?: string;
  centered: boolean;
}) {
  return (
    <DialogHeader
      className={cn(
        'flex flex-col space-y-1 sm:flex-row sm:items-start sm:justify-between sm:space-y-0',
        centered && 'items-center text-center sm:flex-col sm:items-center sm:justify-center'
      )}
    >
      <div>
        {title ? (
          <DialogTitle
            data-ux-critical
            className="text-lg leading-none font-semibold tracking-tight"
          >
            {title}
          </DialogTitle>
        ) : null}
        {description ? (
          <DialogDescription className="mt-2 text-sm text-muted-foreground">
            {description}
          </DialogDescription>
        ) : null}
      </div>
    </DialogHeader>
  );
}

function ModalFooterActions({
  primaryActionLabel,
  onPrimaryAction,
  primaryActionDisabled,
  secondaryActionLabel,
  onSecondaryAction,
  centered,
}: Pick<
  ModalSheetProps,
  | 'primaryActionLabel'
  | 'onPrimaryAction'
  | 'primaryActionDisabled'
  | 'secondaryActionLabel'
  | 'onSecondaryAction'
> & { centered: boolean }) {
  return (
    <DialogFooter
      className={cn(
        'flex flex-col-reverse gap-y-2 sm:flex-row sm:justify-end sm:space-x-2',
        // Takeover CTAs pin to the bottom of the screen.
        centered && 'mt-auto w-full flex-col pt-4 sm:justify-center [&>*]:w-full sm:[&>*]:w-auto',
        centered && 'max-sm:[&>*]:min-h-[52px]'
      )}
    >
      {primaryActionLabel ? (
        <button
          onClick={onPrimaryAction}
          disabled={primaryActionDisabled}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50"
        >
          <span>{primaryActionLabel}</span>
        </button>
      ) : null}
      {secondaryActionLabel ? (
        <button
          onClick={onSecondaryAction}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-input bg-background px-4 text-sm font-medium text-secondary-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50"
        >
          <span>{secondaryActionLabel}</span>
        </button>
      ) : null}
    </DialogFooter>
  );
}

/**
 * ModalSheet — elemental dialog/sheet using shadcn/ui Dialog (@radix-ui/react-dialog).
 * Supports standard modal behavior (close icon, escape key) and explicit-dismiss.
 */
function ModalSheet({
  open = true,
  onOpenChange,
  title,
  description,
  children,
  primaryActionLabel = 'Confirm',
  onPrimaryAction,
  primaryActionDisabled,
  secondaryActionLabel = 'Cancel',
  onSecondaryAction,
  explicitDismiss = false,
  footerActions = true,
  variant = 'dialog',
  className,
}: ModalSheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogOverlay className={cn('fixed inset-0 z-50 bg-black/80', className)} />
        <DialogContent
          showClose={!explicitDismiss}
          className={cn(
            'fixed z-50 w-full gap-4 overflow-y-auto overscroll-contain border bg-card shadow-lg',
            // Takeover is a flex column so its footer pins to the bottom; other
            // variants keep the single-column grid. Padding differs per variant below.
            variant === 'takeover' ? 'flex flex-col' : 'grid grid-cols-[minmax(0,1fr)] p-6',
            VARIANT_CLASSES[variant],
            className
          )}
        >
          <ModalHeader title={title} description={description} centered={variant === 'takeover'} />
          {/* Takeover content breathes with generous vertical padding and
              centres in the space above the bottom-pinned footer. */}
          <div
            className={cn(
              'min-w-0 space-y-3',
              variant === 'takeover' ? 'flex flex-1 flex-col justify-center py-10' : 'mt-3'
            )}
          >
            {children}
          </div>
          {footerActions ? (
            <ModalFooterActions
              primaryActionLabel={primaryActionLabel}
              onPrimaryAction={onPrimaryAction}
              primaryActionDisabled={primaryActionDisabled}
              secondaryActionLabel={secondaryActionLabel}
              onSecondaryAction={onSecondaryAction}
              centered={variant === 'takeover'}
            />
          ) : null}
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

export { ModalSheet };

import * as React from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useDockSettle, type DockSettle } from '@/hooks/useDockSettleGate';
import { cn } from '@/lib/utils';

export interface ActionButtonProps extends ButtonProps {
  /** Preserve a >= 44x44 touch target regardless of the visual size prop. */
  iconOnly?: boolean;
  /** Keep taps live while the enclosing dock settles (the clicker must not lock out its own taps). */
  exemptFromDockSettle?: boolean;
}

type ClickHandler = React.MouseEventHandler<HTMLButtonElement>;

/** The dock gate that applies to this button: none when exempt or outside a dock. */
function useButtonSettle(exempt: boolean): { gate: DockSettle | null; settling: boolean } {
  const dock = useDockSettle();
  if (exempt || dock === null) return { gate: null, settling: false };
  return { gate: dock, settling: dock.settling };
}

/** Lets a tap reach `onClick` only when the dock's settle gate admits it. */
function gateClick(gate: DockSettle, onClick: ClickHandler | undefined): ClickHandler {
  return (event) => {
    if (gate.admit(event.currentTarget.textContent.trim())) onClick?.(event);
    else event.preventDefault();
  };
}

/**
 * ActionButton — elemental button with guaranteed iOS touch ergonomics.
 * Wraps the shadcn/ui Button variant/size API and enforces a 44px minimum
 * hit target. Labels are always centered. At >=1024px it is capped at `lg:max-w-72`. Use `iconOnly` to force a square 44x44 target.
 * Inside an action dock, taps are admitted by the dock's settle gate (see DockSettleScope).
 */
const ActionButton = React.forwardRef<HTMLButtonElement, ActionButtonProps>(
  ({ className, iconOnly = false, size, exemptFromDockSettle = false, onClick, ...props }, ref) => {
    const { gate, settling } = useButtonSettle(exemptFromDockSettle);
    const square = iconOnly || size === 'icon';
    return (
      <Button
        ref={ref}
        size={iconOnly ? 'icon' : size}
        // Lets the desktop density CSS keep square icon buttons square (see index.css).
        data-icon={square ? 'true' : undefined}
        aria-disabled={settling || undefined}
        className={cn(
          square ? 'min-h-[44px] min-w-[44px]' : 'min-h-[44px]',
          'touch-manipulation text-center transition-transform select-none active:scale-[0.98]',
          // Desktop (>=1024px): content-sized with a sane cap, never a full-width slab. Rows that
          // really are list cards opt out with `lg:max-w-none` (see ContractListingRow).
          'lg:max-w-72',
          settling && 'opacity-60',
          className
        )}
        onClick={gate ? gateClick(gate, onClick) : onClick}
        {...props}
      />
    );
  }
);
ActionButton.displayName = 'ActionButton';

export { ActionButton };

import * as React from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ActionButtonProps extends ButtonProps {
  /** Preserve a >= 44x44 touch target regardless of the visual size prop. */
  iconOnly?: boolean;
}

/**
 * ActionButton — elemental button with guaranteed iOS touch ergonomics.
 * Wraps the shadcn/ui Button variant/size API and enforces a 44px minimum
 * hit target. Labels are always centered. Use `iconOnly` to force a square 44x44 target.
 */
const ActionButton = React.forwardRef<HTMLButtonElement, ActionButtonProps>(
  ({ className, iconOnly = false, size, ...props }, ref) => (
    <Button
      ref={ref}
      size={iconOnly ? 'icon' : size}
      // Lets the desktop density CSS keep square icon buttons square (see index.css).
      data-icon={iconOnly || size === 'icon' ? 'true' : undefined}
      className={cn(
        iconOnly || size === 'icon' ? 'min-h-[44px] min-w-[44px]' : 'min-h-[44px]',
        'touch-manipulation text-center transition-transform select-none active:scale-[0.98]',
        className
      )}
      {...props}
    />
  )
);
ActionButton.displayName = 'ActionButton';

export { ActionButton };

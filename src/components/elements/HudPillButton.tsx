import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActionButton, type ActionButtonProps } from '@/components/elements/ActionButton';

export interface HudPillButtonProps extends Omit<
  ActionButtonProps,
  'variant' | 'size' | 'iconOnly' | 'children'
> {
  icon: LucideIcon;
  /** The visible word beside the icon. */
  label: string;
  /** Classes for the word, e.g. `max-[359px]:sr-only` to leave only the icon on a narrow phone. */
  labelClassName?: string;
}

/**
 * HudPillButton — a compact muted pill with an icon and a word, as used for the HUD `Help` and
 * `Next?` buttons. The pill matches the sibling HUD chips; the button around it keeps a full
 * 44px touch target.
 */
export function HudPillButton({
  icon: Icon,
  label,
  labelClassName,
  className,
  ...rest
}: HudPillButtonProps) {
  return (
    <ActionButton
      variant="ghost"
      size="sm"
      className={cn('-my-2 min-w-[44px] shrink-0 px-1', className)}
      {...rest}
    >
      <span className="flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-label font-medium whitespace-nowrap text-foreground">
        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
        <span className={labelClassName}>{label}</span>
      </span>
    </ActionButton>
  );
}

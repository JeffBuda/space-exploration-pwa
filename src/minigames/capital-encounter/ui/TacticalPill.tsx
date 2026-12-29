import { ActionButton } from '@/components/elements/ActionButton';
import { cn } from '@/lib/utils';

/** `danger` is for fleeing; every other pill is `default`. */
export type PillTone = 'default' | 'danger';

/** A pressed pill is a tinted outline, never solid, so FIRE stays the one solid cyan on the screen. */
const PRESSED: Readonly<Record<PillTone, string>> = {
  default:
    'border-primary bg-primary/15 text-primary ring-1 ring-primary hover:bg-primary/20 hover:text-primary',
  danger:
    'border-danger bg-danger-bg text-danger ring-1 ring-danger hover:bg-danger-bg hover:text-danger',
};

const IDLE: Readonly<Record<PillTone, string>> = {
  default: '',
  danger: 'border-danger-border text-danger hover:bg-danger-bg/50 hover:text-danger',
};

export interface TacticalPillProps {
  readonly label: string;
  /** The second line: a reading, or the reason the pill cannot be used. */
  readonly detail: string;
  readonly pressed: boolean;
  readonly disabled?: boolean;
  readonly tone?: PillTone;
  /** Spoken in place of the two lines, when they are too terse alone; it must begin with `label`. */
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly onPress: () => void;
}

/** A two-line toggle button: a name over a reading, tinted when on and dimmed when it cannot be used. */
export function TacticalPill({
  label,
  detail,
  pressed,
  disabled = false,
  tone = 'default',
  ariaLabel,
  className,
  onPress,
}: TacticalPillProps) {
  return (
    <ActionButton
      size="sm"
      variant="outline"
      aria-pressed={pressed}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onPress}
      className={cn(
        'h-auto flex-col gap-0 px-1 py-1 text-xs leading-tight',
        pressed ? PRESSED[tone] : IDLE[tone],
        'disabled:border-border/50 disabled:bg-transparent disabled:text-muted-foreground disabled:opacity-60',
        className
      )}
    >
      <span className="max-w-full truncate">{label}</span>
      <span className="max-w-full truncate font-mono text-label tabular-nums">{detail}</span>
    </ActionButton>
  );
}

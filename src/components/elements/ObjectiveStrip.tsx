import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';

export interface ObjectiveStripProps {
  /** What to do, e.g. "Scan Cantor b". */
  title: string;
  /** Why, e.g. "New: Fe, Ni". */
  detail: string;
  /** Present when tapping the strip takes the player somewhere; absent renders a plain note. */
  onPress?: () => void;
  /** Present when tapping the strip should open the elaboration modal instead of navigating directly. */
  onExplain?: () => void;
  /** Fuller explanation shown in the elaboration modal. */
  explanation?: string;
  /** Why this step matters for Mission completion or a successful end game. */
  missionConnection?: string;
  /** Label for the modal's primary (go) action. */
  primaryLabel?: string;
  /** True while an overlay covers the screen, so the strip cannot be reached through it. */
  inert?: boolean;
  className?: string;
}

const ROW_CLASSES =
  'flex min-h-11 w-full min-w-0 shrink-0 items-center gap-2 border-t border-border bg-muted/40 px-3 text-label';

function StripText({ title, detail }: Pick<ObjectiveStripProps, 'title' | 'detail'>) {
  return (
    <span className="min-w-0 flex-1 truncate text-left" title={`${title} · ${detail}`}>
      <span className="font-semibold text-foreground">{title}</span>
      <span className="text-muted-foreground"> · {detail}</span>
    </span>
  );
}

/**
 * ObjectiveStrip — one line, at least 44px tall, naming the single most useful next step:
 * `NEXT  Scan Cantor b · New: Fe, Ni ›`. It is a button when the step has somewhere to go.
 */
export function ObjectiveStrip({
  title,
  detail,
  onPress,
  onExplain,
  inert,
  className,
}: ObjectiveStripProps) {
  const label = (
    <>
      <StatusBadge tone="neutral" compact className="h-5 shrink-0 font-bold tracking-wide">
        NEXT
      </StatusBadge>
      <StripText title={title} detail={detail} />
    </>
  );
  if (!onPress) {
    return (
      <p
        role="note"
        aria-label="Next step"
        data-testid="objective-strip"
        inert={inert}
        className={cn(ROW_CLASSES, className)}
      >
        {label}
      </p>
    );
  }
  return (
    <ActionButton
      variant="ghost"
      aria-label={`Next: ${title}. ${detail}`}
      data-testid="objective-strip"
      data-row
      inert={inert}
      className={cn(
        ROW_CLASSES,
        'h-auto justify-start rounded-none font-normal lg:max-w-none',
        className
      )}
      onClick={onExplain ?? onPress}
    >
      {label}
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
    </ActionButton>
  );
}

import { useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Minus,
  Navigation,
  Plus,
  Route,
  ScanSearch,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { useSheetDrag, type SheetDragProps } from '@/hooks/useSheetDrag';
import type { SelectionActionIcon, SelectionActionView } from '@/lib/selectionSheetView';
import { nextDetentAfterDrag, toggledDetent, type SelectionDetent } from '@/lib/sheetDetent';
import { cn } from '@/lib/utils';

const ACTION_ICONS: Record<SelectionActionIcon, LucideIcon> = {
  route: Route,
  plus: Plus,
  minus: Minus,
  scan: ScanSearch,
  goto: Navigation,
};

export type SelectionSheetPlacement = 'bottom' | 'card';

export interface SelectionSheetProps {
  title: string;
  subtitle?: string;
  /** StatusBadge chips beside the title: Frontier, Unscanned, You are here, Destination. */
  badges?: ReactNode;
  /** The one primary button; pressing it commits what the sheet describes. */
  action?: SelectionActionView;
  /** One muted line shown in the button's place: why there is nothing to commit. */
  note?: string;
  /** Closes the sheet; omitted on a read-only preview, which has no close button. */
  onClose?: () => void;
  /** A phone's bottom sheet, or the desktop's floating card: no handle, always showing its details. */
  placement?: SelectionSheetPlacement;
  /** The details, shown when the sheet is expanded. Without them the sheet has no handle. */
  children?: ReactNode;
}

function SheetGrabber() {
  return <div aria-hidden className="mx-auto mt-1.5 h-1 w-10 rounded-full bg-border" />;
}

function DetailsToggle(props: { expanded: boolean; title: string; onToggle: () => void }) {
  const Chevron = props.expanded ? ChevronDown : ChevronUp;
  return (
    <ActionButton
      variant="ghost"
      iconOnly
      aria-expanded={props.expanded}
      aria-label={`${props.expanded ? 'Hide' : 'Show'} details of ${props.title}`}
      onClick={props.onToggle}
    >
      <Chevron aria-hidden className="size-5" />
    </ActionButton>
  );
}

function SheetTitle(props: Pick<SelectionSheetProps, 'title' | 'subtitle' | 'badges'>) {
  return (
    <div className="min-w-0 flex-1 py-0.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-base font-bold text-foreground">{props.title}</span>
        {props.badges ? (
          <span className="flex shrink-0 flex-wrap items-center gap-1">{props.badges}</span>
        ) : null}
      </div>
      {props.subtitle ? (
        <div className="truncate text-label text-muted-foreground">{props.subtitle}</div>
      ) : null}
    </div>
  );
}

function SheetCommit({ action, note }: Pick<SelectionSheetProps, 'action' | 'note'>) {
  if (action) {
    const Icon = action.icon ? ACTION_ICONS[action.icon] : null;
    return (
      <div className="px-3 pb-2">
        <ActionButton
          variant="default"
          className="min-h-[48px] w-full"
          aria-label={action.ariaLabel}
          disabled={action.disabled}
          onClick={action.onPress}
        >
          {Icon ? <Icon aria-hidden className="mr-2 size-4" /> : null}
          {action.label}
        </ActionButton>
      </div>
    );
  }
  return note ? <p className="px-3 pb-2 text-label text-muted-foreground">{note}</p> : null;
}

interface SheetDetent {
  detent: SelectionDetent;
  expanded: boolean;
  /** Pointer handlers for the draggable header zone; none on a card, which has no handle. */
  dragZone: Partial<SheetDragProps> & { className?: string };
  onToggle: () => void;
  onClose?: () => void;
}

/** Peek and expanded detents, moved by the toggle or a drag; a click that ends a drag is ignored. */
function useSheetDetent(options: {
  card: boolean;
  expandable: boolean;
  onClose?: () => void;
}): SheetDetent {
  const { card, expandable, onClose } = options;
  const [detent, setDetent] = useState<SelectionDetent>('peek');
  const drag = useSheetDrag((deltaY) => {
    const next = nextDetentAfterDrag(detent, deltaY);
    if (next === 'close') onClose?.();
    else if (expandable) setDetent(next);
  });
  return {
    detent,
    expanded: card || detent === 'expanded',
    dragZone: card ? {} : { ...drag.dragProps, className: 'touch-none' },
    onToggle: () => {
      if (!drag.consumeDrag()) setDetent(toggledDetent(detent));
    },
    onClose: onClose
      ? () => {
          if (!drag.consumeDrag()) onClose();
        }
      : undefined,
  };
}

interface SheetHeaderProps extends Pick<SelectionSheetProps, 'title' | 'subtitle' | 'badges'> {
  expandable: boolean;
  expanded: boolean;
  onToggle: () => void;
  onClose?: () => void;
}

function SheetHeader(props: SheetHeaderProps) {
  const { title, expandable, expanded, onToggle, onClose } = props;
  return (
    <>
      {expandable ? <SheetGrabber /> : null}
      <header className="flex items-center gap-1 pr-1 pl-3">
        <SheetTitle title={title} subtitle={props.subtitle} badges={props.badges} />
        {expandable ? (
          <DetailsToggle expanded={expanded} title={title} onToggle={onToggle} />
        ) : null}
        {onClose ? (
          <ActionButton variant="ghost" iconOnly aria-label={`Close ${title}`} onClick={onClose}>
            <X aria-hidden className="size-5" />
          </ActionButton>
        ) : null}
      </header>
    </>
  );
}

const FRAME_CLASS: Record<SelectionSheetPlacement, string> = {
  bottom: 'rounded-t-2xl border-b-0',
  card: 'rounded-xl',
};

/**
 * SelectionSheet — what a tapped place on a map offers: its name and state, the one button that
 * commits to it, and, when expanded, its details. It is a standard (non-modal) bottom sheet, so
 * the map behind it stays live; on desktop the same content floats as a card with no handle.
 * The caller gives it a `key` per target, so a new target opens at its peek.
 */
export function SelectionSheet(props: SelectionSheetProps) {
  const { title, onClose, placement = 'bottom', children } = props;
  const card = placement === 'card';
  const expandable = !card && children !== undefined && children !== null;
  const sheet = useSheetDetent({ card, expandable, onClose });
  return (
    <section
      aria-label={`${title} details`}
      data-testid="selection-sheet"
      data-placement={placement}
      data-detent={card ? undefined : sheet.detent}
      className={cn(
        'flex max-h-[40dvh] flex-col border border-border bg-popover text-popover-foreground shadow-lg',
        FRAME_CLASS[placement]
      )}
    >
      <div {...sheet.dragZone}>
        <SheetHeader
          title={title}
          subtitle={props.subtitle}
          badges={props.badges}
          expandable={expandable}
          expanded={sheet.expanded}
          onToggle={sheet.onToggle}
          onClose={sheet.onClose}
        />
      </div>
      <SheetCommit action={props.action} note={props.note} />
      {sheet.expanded && children ? (
        <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain px-3 pb-3">
          {children}
        </div>
      ) : null}
    </section>
  );
}

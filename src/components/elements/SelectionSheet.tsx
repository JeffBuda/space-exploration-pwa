import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { ScrollRegion } from '@/components/ui/ScrollRegion';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import type { SelectionActionView } from '@/lib/selectionSheetView';
import type { SelectionDetent } from '@/lib/sheetDetent';
import { cn } from '@/lib/utils';
import { SelectionSheetActionButton } from './SelectionSheetAction';

export type SelectionSheetAction = SelectionActionView;

export interface SelectionSheetProps {
  title: string;
  subtitle?: string;
  /** StatusBadge chips next to the title (Frontier, Unscanned, You are here, Destination). */
  badges?: ReactNode;
  /** The ONE primary: what pressing it commits. */
  action?: SelectionSheetAction;
  /** One muted line saying why there is no action. */
  note?: string;
  onClose: () => void;
  /** `bottom` is the phone sheet; `card` is the desktop floating card (no handle, always open). */
  placement?: 'bottom' | 'card';
  /** The details, shown in the expanded detent. Without any there is no handle. */
  children?: ReactNode;
}

const PLACEMENT_CLASS = {
  bottom:
    'rounded-t-2xl border-t border-border bg-card shadow-[0_-12px_32px_hsl(var(--background)/0.7)]',
  card: 'rounded-xl border border-[hsl(var(--color-warning-border))] bg-popover text-popover-foreground shadow-md',
} as const;

function Titles(props: Pick<SelectionSheetProps, 'title' | 'subtitle' | 'badges'>) {
  return (
    <span className="flex min-w-0 flex-col items-start gap-0.5 text-left">
      <span className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="text-body font-bold text-foreground">{props.title}</span>
        {props.badges}
      </span>
      {props.subtitle ? (
        <span className="text-label font-normal text-muted-foreground">{props.subtitle}</span>
      ) : null}
    </span>
  );
}

function CloseButton({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <ActionButton variant="ghost" iconOnly aria-label={`Close ${title}`} onClick={onClose}>
      <X aria-hidden className="size-4" />
    </ActionButton>
  );
}

interface HandleProps extends Pick<SelectionSheetProps, 'title' | 'subtitle' | 'badges'> {
  expanded: boolean;
  detailsId: string;
  detent: SelectionDetent;
  onDetentChange: (detent: SelectionDetent) => void;
  onClose: () => void;
}

/** The title row doubles as the handle: tap to show or hide the details, or drag it. */
function HandleHeader(props: HandleProps) {
  const { expanded, detailsId, detent, onDetentChange, onClose } = props;
  const drag = useSheetDrag({ detent, onDetentChange, onClose });
  const Chevron = expanded ? ChevronDown : ChevronUp;
  return (
    <div className="flex items-start justify-between gap-1">
      <ActionButton
        variant="ghost"
        aria-expanded={expanded}
        aria-controls={expanded ? detailsId : undefined}
        aria-label={expanded ? 'Hide details' : 'Show details'}
        className="h-auto min-w-0 flex-1 touch-none flex-col items-stretch gap-1 rounded-t-2xl rounded-b-none px-3 pt-1.5 pb-1 whitespace-normal"
        onClick={() => {
          if (!drag.consumeDrag()) onDetentChange(expanded ? 'peek' : 'expanded');
        }}
        {...drag.handlers}
      >
        <span aria-hidden className="mx-auto h-1 w-10 rounded-full bg-muted-foreground/50" />
        <span className="flex items-center justify-between gap-2">
          <Titles title={props.title} subtitle={props.subtitle} badges={props.badges} />
          <Chevron aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </span>
      </ActionButton>
      <CloseButton title={props.title} onClose={onClose} />
    </div>
  );
}

function PlainHeader(
  props: Pick<SelectionSheetProps, 'title' | 'subtitle' | 'badges' | 'onClose'>
) {
  return (
    <div className="flex items-start justify-between gap-1 pl-3">
      <div className="min-w-0 flex-1 pt-2">
        <Titles title={props.title} subtitle={props.subtitle} badges={props.badges} />
      </div>
      <CloseButton title={props.title} onClose={props.onClose} />
    </div>
  );
}

function SheetActions({ action, note }: Pick<SelectionSheetProps, 'action' | 'note'>) {
  if (!action && !note) return null;
  return (
    <div className="flex shrink-0 flex-col gap-1 px-3 pb-3">
      {action ? (
        <SelectionSheetActionButton action={action} />
      ) : (
        <p className="text-label text-muted-foreground">{note}</p>
      )}
    </div>
  );
}

function hasDetails(children: ReactNode): boolean {
  return children !== undefined && children !== null && children !== false;
}

/**
 * SelectionSheet — what the player picked on the map, with the one button that commits it. It is a
 * non-modal standard bottom sheet (the map stays live behind it): a peek with title, chips and the
 * action, and an expanded detent that adds the details. Callers key it by the picked target, so a
 * new pick starts at the peek again. On desktop it is a floating card with no handle.
 */
export function SelectionSheet(props: SelectionSheetProps) {
  const { title, children, placement = 'bottom' } = props;
  const [detent, setDetent] = useState<SelectionDetent>('peek');
  const detailsId = useId();
  const card = placement === 'card';
  const expanded = card || detent === 'expanded';
  return (
    <section
      aria-label={`${title} details`}
      data-testid="selection-sheet"
      data-placement={placement}
      data-detent={card ? undefined : detent}
      className={cn(
        'pointer-events-auto flex max-h-[40dvh] min-h-0 flex-col overflow-hidden',
        PLACEMENT_CLASS[placement]
      )}
    >
      {!card && hasDetails(children) ? (
        <HandleHeader
          {...props}
          expanded={expanded}
          detailsId={detailsId}
          detent={detent}
          onDetentChange={setDetent}
        />
      ) : (
        <PlainHeader {...props} />
      )}
      <SheetActions action={props.action} note={props.note} />
      {expanded && hasDetails(children) ? (
        <ScrollRegion
          id={detailsId}
          aria-label={`${title} facts`}
          className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain border-t border-border px-3 py-2"
        >
          {children}
        </ScrollRegion>
      ) : null}
    </section>
  );
}

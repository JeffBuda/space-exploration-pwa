import type { MapBadge } from '@/lib/mapBadges';

/** The glyph on the sheet's one button. */
export type SelectionActionIcon = 'route' | 'plus' | 'minus' | 'scan' | 'goto';

/** The sheet's one primary button: what it says, and what pressing it commits. */
export interface SelectionActionView {
  readonly label: string;
  /** Spoken name when the label alone is ambiguous, e.g. "Chart course to Vega". */
  readonly ariaLabel?: string;
  readonly icon?: SelectionActionIcon;
  readonly disabled?: boolean;
  readonly onPress: () => void;
}

export type SelectionChipTone = 'neutral' | 'action' | 'success' | 'caution' | 'danger';

/** A status chip beside the title: Frontier, Unscanned, You are here, Destination, On course. */
export interface SelectionChip {
  readonly label: string;
  readonly tone: SelectionChipTone;
}

export interface SelectionFact {
  readonly label: string;
  readonly value: string;
}

/** What the expanded sheet lists under the button. */
export type SelectionDetailsView =
  | {
      readonly kind: 'system';
      readonly facts: readonly SelectionFact[];
      readonly badges: readonly MapBadge[];
    }
  | {
      readonly kind: 'body';
      /** Scanned: the elements that can be mined here. Null: nothing is known yet. */
      readonly elements: readonly { readonly symbol: string; readonly name: string }[] | null;
    };

/** Everything the selection sheet shows for one target; a plain view model with no React in it. */
export interface SelectionSheetView {
  /** Changes with the target, so a new selection reopens the sheet at its peek. */
  readonly key: string;
  readonly title: string;
  readonly subtitle: string;
  readonly chips: readonly SelectionChip[];
  readonly action?: SelectionActionView;
  /** One muted line shown when there is no button: why there is nothing to commit. */
  readonly note?: string;
  readonly details: SelectionDetailsView;
}

/** Asks for the sheet of a selection; null when the target no longer exists. */
export interface SelectionDescribeOptions {
  /** A hover preview: it reads the target and offers nothing to press. */
  readonly preview?: boolean;
  /** Desktop clicks chart the course themselves, so the sheet never offers a course button. */
  readonly desktop?: boolean;
}

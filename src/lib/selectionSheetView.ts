import type { MapSelection } from '@/lib/mapSelection';
import type { MapBadge } from '@/lib/mapBadges';

/** Chip tones; they match the elemental `StatusBadge` tones. */
export type SelectionBadgeTone = 'neutral' | 'action' | 'success' | 'caution' | 'danger';

export interface SelectionBadgeView {
  readonly label: string;
  readonly tone: SelectionBadgeTone;
}

export type SelectionActionIcon = 'route' | 'plus' | 'minus' | 'scan' | 'goto';

/** The one primary button of a selection: what pressing it commits. */
export interface SelectionActionView {
  readonly label: string;
  readonly ariaLabel?: string;
  readonly icon?: SelectionActionIcon;
  readonly disabled?: boolean;
  readonly onPress: () => void;
}

export interface SelectionFactView {
  readonly label: string;
  readonly value: string;
}

export interface SelectionElementView {
  readonly symbol: string;
  readonly name: string;
}

/** The expanded detent: what the picked star or body carries. */
export type SelectionDetailsView =
  | {
      readonly kind: 'system';
      readonly facts: readonly SelectionFactView[];
      readonly badges: readonly MapBadge[];
    }
  | {
      readonly kind: 'body';
      readonly scanned: boolean;
      readonly elements: readonly SelectionElementView[];
    };

/** Everything a selection prints, already worded: the sheet only lays it out. */
export interface SelectionSheetView {
  /** Stable per target; the sheet remounts at its peek when it changes. */
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly badges: readonly SelectionBadgeView[];
  /** The one primary; absent when nothing can be done (see `note`). */
  readonly action?: SelectionActionView;
  /** One muted line saying why there is no action. */
  readonly note?: string;
  readonly details: SelectionDetailsView;
}

/**
 * Resolves a pick into what its sheet shows; the shell injects it into the map stage, so the
 * components never read the run themselves. Null when the target is not on the known map.
 */
export type SelectionDescriber = (
  selection: MapSelection,
  options: { readonly preview: boolean }
) => SelectionSheetView | null;

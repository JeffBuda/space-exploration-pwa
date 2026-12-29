import type { MapSelection, MapSelectionControl } from '@/lib/mapSelection';
import type { SelectionSheetView } from '@/lib/selectionSheetView';
import { vi, type Mock } from 'vitest';

/** A star's selection sheet as a plain view model, for tests of what draws it. */
export function systemSheetFixture(
  overrides: Partial<SelectionSheetView> = {}
): SelectionSheetView {
  return {
    key: 'system:aaa',
    title: 'AAA',
    subtitle: 'Star system · Discovered',
    chips: [],
    details: {
      kind: 'system',
      facts: [
        { label: 'Status', value: 'Discovered' },
        { label: 'Visited', value: 'No' },
        { label: 'Spaceport', value: 'None' },
        { label: 'Bodies', value: '2' },
      ],
      bodies: null,
      badges: [],
    },
    ...overrides,
  };
}

/** A selection control that records what the player picked. */
export interface RecordingSelection extends MapSelectionControl {
  readonly select: Mock<(selection: MapSelection) => void>;
  readonly clear: Mock<() => void>;
}

export function selectionControlFixture(
  selection: MapSelectionControl['selection'] = null
): RecordingSelection {
  return { selection, select: vi.fn(), clear: vi.fn() };
}

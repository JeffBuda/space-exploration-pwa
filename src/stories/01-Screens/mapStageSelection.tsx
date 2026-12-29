import { useState } from 'react';
import type { MapSelection, MapSelectionControl } from '@/lib/mapSelection';
import type { SelectionSheetView } from '@/lib/selectionSheetView';
import type { DescribeSelection } from '@/lib/stageSelection';
import { noop } from '@/lib/noop';
import { lookup } from '@/lib/records';
import { STAGE_BODY, STAGE_NODES } from './mapStageData';

/** A selection the story can change by tapping the map, starting from `initial`. */
export function useDemoSelection(initial: MapSelection | null = null): MapSelectionControl {
  const [selection, select] = useState(initial);
  return { selection, select, clear: () => select(null) };
}

function bodyView(selection: Extract<MapSelection, { kind: 'body' }>): SelectionSheetView {
  return {
    key: `body:${selection.bodyId}`,
    title: STAGE_BODY.name,
    subtitle: 'Planet',
    chips: [{ label: 'Unscanned', tone: 'neutral' }],
    action: { label: `Scan ${STAGE_BODY.name}`, icon: 'scan', onPress: noop },
    details: { kind: 'body', elements: null },
  };
}

/** The sheet a story shows for a tapped star or body: its name, one button, its facts. */
export const describeStageSelection: DescribeSelection = (selection, options) => {
  if (selection.kind === 'body') return bodyView(selection);
  const node = lookup(STAGE_NODES, selection.systemId);
  if (!node) return null;
  const here = selection.systemId === 'sol';
  const charts = !here && !options.preview && !options.desktop;
  return {
    key: `system:${node.id}`,
    title: node.name,
    subtitle: `Star system · ${node.isDiscovered ? 'Discovered' : 'Uncharted'}`,
    chips: here
      ? [{ label: 'You are here', tone: 'action' }]
      : node.isFrontier
        ? [{ label: 'Frontier', tone: 'caution' }]
        : [],
    action: charts
      ? {
          label: 'Chart course',
          ariaLabel: `Chart course to ${node.name}`,
          icon: 'route',
          onPress: noop,
        }
      : undefined,
    details: {
      kind: 'system',
      facts: [
        { label: 'Status', value: 'Discovered' },
        { label: 'Visited', value: here ? 'Yes' : 'No' },
        { label: 'Spaceport', value: node.hasSpaceport ? 'Active Port' : 'None' },
        { label: 'Bodies', value: String(node.bodyCount) },
      ],
      bodies: null,
      badges: [],
    },
  };
};

import { GAME_CONSTANTS } from '@/engine/constants';
import type { GameState } from '@/engine/gameStateMachine';
import type { StarNode } from '@/engine/mapTypes';
import { currentDestinationId, routeAnchorId } from '@/engine/routeEngine';
import type { HubView } from '@/app/shellTypes';
import { formatWholeNumber } from '@/lib/formatNumber';
import { getElementBySymbol, type CelestialBody } from '@/lib/game';
import { planEditModeTap } from '@/lib/knownMap';
import type { MapBadges } from '@/lib/mapBadges';
import { selectionKey, type MapSelection } from '@/lib/mapSelection';
import { lookup } from '@/lib/records';
import type {
  SelectionActionView,
  SelectionBadgeView,
  SelectionSheetView,
} from '@/lib/selectionSheetView';

/** What the sheet reads from the run and the shell. */
export interface SelectionSheetInput {
  readonly state: GameState;
  readonly view: Pick<
    HubView,
    'dispatch' | 'bodies' | 'onEditModeNodeTap' | 'onScanSystem' | 'isCurrentSystemScanned'
  >;
  /** The known map: only these stars can be picked. */
  readonly nodes: Readonly<Record<string, StarNode>>;
  readonly badges: MapBadges;
  /** At a hub the dock owns Scan System, so the sheet never offers it. */
  readonly hub: boolean;
  /** Scan System exists only while the ship is not underway. */
  readonly canScan: boolean;
  /** The desktop card: a click already charted the course, so it offers no course action. */
  readonly card: boolean;
}

export interface SelectionSheetOptions {
  /** A hover preview: read-only, so no action and no note. */
  readonly preview: boolean;
}

interface Outcome {
  readonly action?: SelectionActionView;
  readonly note?: string;
}

function courseAction(state: GameState, node: StarNode, onPress: () => void): SelectionActionView {
  const route = state.activeRoute;
  const at = route.indexOf(node.id);
  if (route.length === 0) {
    return {
      label: 'Chart course',
      ariaLabel: `Chart course to ${node.name}`,
      icon: 'route',
      onPress,
    };
  }
  if (at === -1) {
    return { label: 'Add stop', ariaLabel: `Add stop at ${node.name}`, icon: 'plus', onPress };
  }
  if (at === route.length - 1) {
    return {
      label: 'Remove stop',
      ariaLabel: `Remove stop at ${node.name}`,
      icon: 'minus',
      onPress,
    };
  }
  return {
    label: 'End course here',
    ariaLabel: `End course here at ${node.name}`,
    icon: 'route',
    onPress,
  };
}

/** The course tap this star would make, or why it cannot: the same rules a tap used to apply. */
function systemAction(input: SelectionSheetInput, node: StarNode): Outcome {
  const { state, view } = input;
  const plan = planEditModeTap(state, node.id, { autoRoute: false });
  if (plan.error !== null) return { note: plan.error };
  // The course's own start would only clear it, and Clear owns that.
  if (node.id === routeAnchorId(state)) return {};
  return { action: courseAction(state, node, () => view.onEditModeNodeTap(node.id)) };
}

function scanSystemAction(input: SelectionSheetInput): Outcome {
  const { state, view, hub, canScan } = input;
  if (hub || !canScan || view.isCurrentSystemScanned) return {};
  const cost = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;
  return {
    action: {
      label: `Scan System (${formatWholeNumber(cost)} EN)`,
      icon: 'scan',
      disabled: state.currentEnergy < cost,
      onPress: view.onScanSystem,
    },
  };
}

function systemOutcome(input: SelectionSheetInput, node: StarNode): Outcome {
  const here = node.id === input.state.currentLocationId;
  const scan = here ? scanSystemAction(input) : {};
  if (input.card) return scan;
  const course = systemAction(input, node);
  return course.action || course.note ? course : scan;
}

function systemBadges(state: GameState, node: StarNode, here: boolean): SelectionBadgeView[] {
  const chips: SelectionBadgeView[] = [];
  if (node.isFrontier && !here) chips.push({ label: 'Frontier', tone: 'caution' });
  if (here) chips.push({ label: 'You are here', tone: 'action' });
  if (node.id === currentDestinationId(state)) {
    chips.push({ label: 'Destination', tone: 'neutral' });
  } else if (state.activeRoute.includes(node.id)) {
    chips.push({ label: 'On course', tone: 'neutral' });
  }
  return chips;
}

function systemSheet(
  input: SelectionSheetInput,
  systemId: string,
  options: SelectionSheetOptions
): SelectionSheetView | null {
  const node = lookup(input.nodes, systemId);
  if (!node) return null;
  const here = systemId === input.state.currentLocationId;
  return {
    id: selectionKey({ kind: 'system', systemId }),
    title: node.name,
    subtitle: `Star system · ${node.isDiscovered ? 'Discovered' : 'Uncharted'}`,
    badges: systemBadges(input.state, node, here),
    ...(options.preview ? {} : systemOutcome(input, node)),
    details: {
      kind: 'system',
      facts: [
        { label: 'Status', value: node.isDiscovered ? 'Discovered' : 'Uncharted' },
        { label: 'Spaceport', value: node.hasSpaceport ? 'Active Port' : 'None' },
        { label: 'Bodies', value: String(node.bodyCount) },
      ],
      badges: lookup(input.badges, systemId) ?? [],
    },
  };
}

/** Scan <body> is the player's yes and starts the scan at once; a scanned body is only orbited. */
function bodyAction(input: SelectionSheetInput, body: CelestialBody): SelectionActionView {
  const { state, view } = input;
  const scanned = state.scannedBodyIds.includes(body.id);
  return {
    label: `${scanned ? 'Go to' : 'Scan'} ${body.name}`,
    icon: scanned ? 'goto' : 'scan',
    onPress: () =>
      view.dispatch(
        scanned
          ? { type: 'SELECT_BODY', payload: { bodyId: body.id } }
          : { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: body.id } }
      ),
  };
}

function bodyKind(body: CelestialBody, parent: CelestialBody | undefined): string {
  const kind = body.type.charAt(0).toUpperCase() + body.type.slice(1);
  return parent ? `${kind} of ${parent.name}` : kind;
}

function bodySheet(
  input: SelectionSheetInput,
  selection: Extract<MapSelection, { kind: 'body' }>,
  options: SelectionSheetOptions
): SelectionSheetView | null {
  const { bodies } = input.view;
  const body = bodies.find((candidate) => candidate.id === selection.bodyId);
  if (!body) return null;
  const parent = bodies.find((candidate) => candidate.id === body.parentBodyId);
  return {
    id: selectionKey(selection),
    title: body.name,
    subtitle: bodyKind(body, parent),
    badges: body.scanned ? [] : [{ label: 'Unscanned', tone: 'neutral' }],
    ...(options.preview ? {} : { action: bodyAction(input, body) }),
    details: {
      kind: 'body',
      scanned: body.scanned,
      elements: body.minableElements.map(({ symbol }) => ({
        symbol,
        name: getElementBySymbol(symbol)?.name ?? symbol,
      })),
    },
  };
}

/**
 * What a picked star or body offers: its chips, the one primary action that commits it (or the
 * reason there is none) and the details of the expanded sheet. Null when the target is not on
 * the known map, so a stale pick never shows a sheet.
 */
export function buildSelectionSheet(
  input: SelectionSheetInput,
  selection: MapSelection,
  options: SelectionSheetOptions
): SelectionSheetView | null {
  return selection.kind === 'body'
    ? bodySheet(input, selection, options)
    : systemSheet(input, selection.systemId, options);
}

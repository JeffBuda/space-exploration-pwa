import { GAME_CONSTANTS } from '@/engine/constants';
import type { GameState } from '@/engine/gameStateMachine';
import type { CelestialBody as EngineBody } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import { currentDestinationId } from '@/engine/routeEngine';
import type { HubView } from '@/app/shellTypes';
import { formatWholeNumber } from '@/lib/formatNumber';
import { getElementBySymbol, type CelestialBody } from '@/lib/game';
import { planEditModeTap, type EditModeTapPlan } from '@/lib/knownMap';
import { lookup } from '@/lib/records';
import type { MapBadges } from '@/lib/mapBadges';
import { selectionKey, type MapSelection } from '@/lib/mapSelection';
import type {
  SelectionActionIcon,
  SelectionActionView,
  SelectionBodiesView,
  SelectionChip,
  SelectionDescribeOptions,
  SelectionElements,
  SelectionSheetView,
} from '@/lib/selectionSheetView';

/** What the sheet needs to read the map and to commit: the run, the stars the map shows and the handlers. */
export interface SelectionSheetContext {
  readonly state: GameState;
  readonly nodes: Readonly<Record<string, StarNode>>;
  readonly badges?: MapBadges;
  /** At a hub the dock offers Scan System itself, so the sheet never repeats it. */
  readonly hub: boolean;
  readonly view: Pick<HubView, 'dispatch' | 'bodies' | 'onEditModeNodeTap' | 'onScanSystem'>;
  /** False while a blocking sheet holds the ship or the ship is underway: nothing can be scanned. */
  readonly canScan: boolean;
}

type CourseStep = 'chart' | 'add' | 'remove' | 'end';

interface CourseStepCopy {
  readonly label: string;
  readonly ariaLabel: (name: string) => string;
  readonly icon: SelectionActionIcon;
}

const COURSE_STEPS: Readonly<Record<CourseStep, CourseStepCopy>> = {
  chart: { label: 'Chart course', ariaLabel: (name) => `Chart course to ${name}`, icon: 'route' },
  add: { label: 'Add stop', ariaLabel: (name) => `Add stop at ${name}`, icon: 'plus' },
  remove: { label: 'Remove stop', ariaLabel: (name) => `Remove stop at ${name}`, icon: 'minus' },
  end: {
    label: 'End course here',
    ariaLabel: (name) => `End course here at ${name}`,
    icon: 'minus',
  },
};

const BODY_KIND_WORDS: Readonly<Record<CelestialBody['type'], string>> = {
  star: 'Star',
  planet: 'Planet',
  moon: 'Moon',
};

/** A far star whose path would double back over the course clears it and charts a fresh one. */
function replacesCourse(plan: EditModeTapPlan): boolean {
  return plan.actions[0]?.type === 'CLEAR_ROUTE';
}

/** What tapping the star would do to the course: start it, extend it, drop its tail or cut it short. */
function courseStepFor(
  route: readonly string[],
  systemId: string,
  plan: EditModeTapPlan
): CourseStep {
  const at = route.indexOf(systemId);
  if (at === -1) return route.length === 0 || replacesCourse(plan) ? 'chart' : 'add';
  return at === route.length - 1 ? 'remove' : 'end';
}

function isShipsOwnSystem(state: GameState, systemId: string): boolean {
  return state.activeHop === null && systemId === state.currentLocationId;
}

/**
 * The course button of a star, from the same plan a desktop click applies: the engine says whether
 * the star can join the course (over as many charted lanes as it takes), and when it cannot, why.
 * The ship's own star has nothing to chart.
 */
function courseControl(
  ctx: SelectionSheetContext,
  node: StarNode
): Pick<SelectionSheetView, 'action' | 'note'> {
  const { state, view } = ctx;
  if (isShipsOwnSystem(state, node.id)) return {};
  const plan = planEditModeTap(state, node.id, { autoRoute: true });
  if (plan.actions.length === 0) return plan.error ? { note: plan.error } : {};
  const copy = COURSE_STEPS[courseStepFor(state.activeRoute, node.id, plan)];
  return {
    action: {
      label: copy.label,
      ariaLabel: copy.ariaLabel(node.name),
      icon: copy.icon,
      onPress: () => view.onEditModeNodeTap(node.id),
    },
  };
}

/** Scan System on the ship's own unscanned star, where no dock offers it. */
function scanControl(ctx: SelectionSheetContext, node: StarNode): SelectionActionView | undefined {
  const { state, view } = ctx;
  const cost = GAME_CONSTANTS.FRONTIER_SCAN_ENERGY_COST;
  const unscanned = !state.scannedSystemIds.includes(node.id);
  if (!isShipsOwnSystem(state, node.id) || ctx.hub || !ctx.canScan || !unscanned) return undefined;
  return {
    label: `Scan System (${formatWholeNumber(cost)} EN)`,
    icon: 'scan',
    disabled: state.currentEnergy < cost,
    onPress: view.onScanSystem,
  };
}

function elementsOf(symbols: readonly string[]): SelectionElements {
  return symbols.map((symbol) => ({ symbol, name: getElementBySymbol(symbol)?.name ?? symbol }));
}

function kindLabel(kind: CelestialBody['type'], parent: { readonly name: string } | undefined) {
  return parent ? `${BODY_KIND_WORDS[kind]} of ${parent.name}` : BODY_KIND_WORDS[kind];
}

/**
 * The bodies of a star the ship has been to, or that a probe has scanned (a probe scans every body
 * of the system it reaches). Anywhere else its bodies are unknown, so there is nothing to list.
 */
function systemBodies(state: GameState, node: StarNode): SelectionBodiesView | null {
  const bodies = lookup(state.universeBodies, node.id) ?? [];
  const isScanned = (body: EngineBody) => state.scannedBodyIds.includes(body.id);
  const scannedCount = bodies.filter(isScanned).length;
  if (bodies.length === 0 || (scannedCount === 0 && !state.visitedSystemIds.includes(node.id))) {
    return null;
  }
  return {
    summary:
      scannedCount === 0
        ? 'None scanned yet'
        : `${String(scannedCount)} of ${String(bodies.length)} scanned`,
    lines: bodies.map((body) => ({
      id: body.id,
      name: body.name,
      kind: kindLabel(
        body.kind,
        bodies.find((candidate) => candidate.id === body.parentBodyId)
      ),
      elements: isScanned(body) ? elementsOf(body.minableElements) : null,
    })),
  };
}

function systemChips(state: GameState, node: StarNode): readonly SelectionChip[] {
  const here = isShipsOwnSystem(state, node.id);
  const chips: SelectionChip[] = [];
  if (here) chips.push({ label: 'You are here', tone: 'action' });
  else if (node.isFrontier) chips.push({ label: 'Frontier', tone: 'caution' });
  if (node.id === currentDestinationId(state))
    chips.push({ label: 'Destination', tone: 'caution' });
  if (state.activeRoute.includes(node.id)) chips.push({ label: 'On course', tone: 'success' });
  return chips;
}

function systemSheet(
  ctx: SelectionSheetContext,
  selection: MapSelection,
  options: SelectionDescribeOptions
): SelectionSheetView | null {
  const node = lookup(ctx.nodes, selection.systemId);
  if (!node) return null;
  const course = options.desktop ? {} : courseControl(ctx, node);
  const scan = scanControl(ctx, node);
  return {
    key: selectionKey(selection),
    title: node.name,
    subtitle: `Star system · ${node.isDiscovered ? 'Discovered' : 'Uncharted'}`,
    chips: systemChips(ctx.state, node),
    action: scan ?? course.action,
    note: scan ? undefined : course.note,
    details: {
      kind: 'system',
      facts: [
        { label: 'Status', value: node.isDiscovered ? 'Discovered' : 'Uncharted' },
        { label: 'Visited', value: ctx.state.visitedSystemIds.includes(node.id) ? 'Yes' : 'No' },
        { label: 'Spaceport', value: node.hasSpaceport ? 'Active Port' : 'None' },
        { label: 'Bodies', value: String(node.bodyCount) },
      ],
      bodies: systemBodies(ctx.state, node),
      badges: ctx.badges ? (lookup(ctx.badges, node.id) ?? []) : [],
    },
  };
}

/** Scan <body> is the player's yes and starts the scan at once; a scanned body is only orbited. */
function bodyAction(ctx: SelectionSheetContext, body: CelestialBody): SelectionActionView {
  const { dispatch } = ctx.view;
  return body.scanned
    ? {
        label: `Go to ${body.name}`,
        icon: 'goto',
        onPress: () => dispatch({ type: 'SELECT_BODY', payload: { bodyId: body.id } }),
      }
    : {
        label: `Scan ${body.name}`,
        icon: 'scan',
        onPress: () => dispatch({ type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: body.id } }),
      };
}

function bodySheet(
  ctx: SelectionSheetContext,
  selection: Extract<MapSelection, { kind: 'body' }>
): SelectionSheetView | null {
  const { bodies } = ctx.view;
  const body = bodies.find((candidate) => candidate.id === selection.bodyId);
  if (!body) return null;
  const parent = bodies.find((candidate) => candidate.id === body.parentBodyId);
  return {
    key: selectionKey(selection),
    title: body.name,
    subtitle: kindLabel(body.type, parent),
    chips: body.scanned ? [] : [{ label: 'Unscanned', tone: 'neutral' }],
    action: bodyAction(ctx, body),
    details: {
      kind: 'body',
      elements: body.scanned ? elementsOf(body.minableElements.map(({ symbol }) => symbol)) : null,
    },
  };
}

/**
 * What the sheet over the map shows for a selection: its name and state, the one button that
 * commits to it (chart, scan or go to) or the reason there is none, and its details. A preview
 * reads the target and offers nothing to press; null when the target is gone.
 */
export function buildSelectionSheet(
  ctx: SelectionSheetContext,
  selection: MapSelection,
  options: SelectionDescribeOptions = {}
): SelectionSheetView | null {
  const sheet =
    selection.kind === 'body' ? bodySheet(ctx, selection) : systemSheet(ctx, selection, options);
  if (!sheet || !options.preview) return sheet;
  return { ...sheet, action: undefined, note: undefined };
}

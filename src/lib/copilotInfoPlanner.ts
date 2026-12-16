/**
 * Read-only reports (`status`, `where`, `cargo`, `energy`, `codex`, `goals`,
 * `help`) and the transcript export commands for the Ship Co-Pilot.
 */
import type { ActiveHop, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { miningCycleSeconds } from '@/engine/mining';
import { selectAchievementsViewModel, toMilestoneSnapshot } from '@/lib/achievements';
import { formatCredits, getElementBySymbol } from '@/lib/game';
import { presentationOf } from '@/game/minigamePresentation';
import { formatWholeNumber } from './formatNumber';
import { lookup } from '@/lib/records';
import { PROBE_SPECS } from '@/lib/probeView';
import { planClock } from './copilotClockPlanner';
import { LIST_TOPICS } from './copilotExactCommands';
import { helpQuickPrompts, helpText } from './copilotHelp';
import { planBodyInfo, planLocalBodies, planMinablesHere } from './copilotLocalInfoPlanner';
import {
  countdownText,
  phaseLabel,
  readOnlyPlan,
  selectedBodyOf,
  systemNameOf,
} from './copilotPlanSupport';
import { planProbeSummary, probeLine } from './copilotProbePlanner';
import { routeSummaryOf } from './copilotRoutePlanner';
import type { CopilotCardRow, CopilotPlan, FinanceCommand, InfoCommand } from './copilotTypes';
import { formatEnergyNeeded } from './hudFormat';

/** File name of the downloadable transcript for a run seed. */
export function copilotLogFileName(seed: string): string {
  return `copilot-log-${seed.replace(/[^A-Za-z0-9_-]+/g, '_')}.txt`;
}

function cargoLine(state: GameState): string {
  const entries = Object.entries(state.cargo).filter(([, quantity]) => quantity > 0);
  if (entries.length === 0) return 'Hold empty';
  return entries.map(([symbol, quantity]) => `${symbol} × ${quantity}`).join(', ');
}

function routeLine(state: GameState): string {
  if (state.activeRoute.length === 0) return 'None plotted';
  const names = state.activeRoute.map((id) => systemNameOf(state, id));
  return `${systemNameOf(state, state.currentLocationId)} → ${names.join(' → ')}`;
}

/** Routes are plotted and flown from these screens, so only they show the Route row. */
const SHOWS_ROUTE: Record<GamePhase, boolean> = {
  INSTALL_GATE: false,
  STAR_SYSTEM_HUB: true,
  SPACEPORT_WELCOME: true,
  SPACEPORT_MARKET: true,
  SPACEPORT_JOB_BOARD: true,
  SPACEPORT_BANK: true,
  IN_TRANSIT: true,
  PIRATE_LOSS: false,
  ORBITING_BODY: false,
  MINIGAME: false,
  LANDED_MINING: false,
  END_GAME: false,
};

/** Phases where the ship is at a body, so the location names it. */
const AT_BODY: Record<GamePhase, boolean> = {
  INSTALL_GATE: false,
  STAR_SYSTEM_HUB: false,
  SPACEPORT_WELCOME: false,
  SPACEPORT_MARKET: false,
  SPACEPORT_JOB_BOARD: false,
  SPACEPORT_BANK: false,
  IN_TRANSIT: false,
  PIRATE_LOSS: false,
  ORBITING_BODY: true,
  MINIGAME: false,
  LANDED_MINING: true,
  END_GAME: false,
};

function locationValue(state: GameState): string {
  if (state.gamePhase === 'IN_TRANSIT' && state.activeHop) return 'In transit';
  const system = systemNameOf(state, state.currentLocationId);
  const body = AT_BODY[state.gamePhase] ? selectedBodyOf(state) : undefined;
  return body ? `${system} › ${body.name}` : system;
}

function miningRows(state: GameState, symbol: string): readonly CopilotCardRow[] {
  const element = getElementBySymbol(symbol);
  if (!element) return [{ label: 'Element', value: symbol }];
  const cycle = miningCycleSeconds(symbol);
  const progress = state.miningProgressSeconds;
  const percent = Math.floor(Math.min(1, progress / cycle) * 100);
  return [
    { label: 'Element', value: `${element.name} (${element.symbol}), ${element.rarity}` },
    { label: 'Next unit in', value: countdownText(Math.max(0, cycle - progress)) },
    { label: 'Cycle progress', value: `${percent}%` },
    { label: 'In cargo', value: `${element.symbol} × ${lookup(state.cargo, symbol) ?? 0}` },
  ];
}

function noElementRow(state: GameState): CopilotCardRow {
  const minable = selectedBodyOf(state)?.minableElements ?? [];
  const listed = minable.length > 0 ? minable.join(', ') : 'none';
  return {
    label: 'Element',
    value: `None selected. Say "mine <element>". Minable here: ${listed}.`,
  };
}

function transitRows(state: GameState, hop: ActiveHop): readonly CopilotCardRow[] {
  const rows: CopilotCardRow[] = [
    { label: 'Destination', value: systemNameOf(state, hop.toNodeId) },
  ];
  if (hop.totalSeconds !== undefined && hop.totalSeconds > 0) {
    const done = 1 - hop.remainingSeconds / hop.totalSeconds;
    rows.push({ label: 'Progress', value: `${Math.floor(Math.min(1, Math.max(0, done)) * 100)}%` });
  }
  rows.push({ label: 'Time left', value: countdownText(hop.remainingSeconds) });
  return rows;
}

function noActivity(): readonly CopilotCardRow[] {
  return [];
}

function miningActivity(state: GameState): readonly CopilotCardRow[] {
  return state.miningElement ? miningRows(state, state.miningElement) : [noElementRow(state)];
}

function transitActivity(state: GameState): readonly CopilotCardRow[] {
  return state.activeHop ? transitRows(state, state.activeHop) : [];
}

function orbitActivity(state: GameState): readonly CopilotCardRow[] {
  const body = selectedBodyOf(state);
  if (!body) return [];
  return [
    {
      label: 'Orbital scan',
      value: state.scannedBodyIds.includes(body.id)
        ? 'Complete. Say "land" to start the landing run.'
        : 'Not scanned yet. Say "scan" to run the Orbital Planet Scanr.',
    },
  ];
}

/** The game on screen, named by its title and kind, and whether the d100 assist can still resolve it. */
function minigameActivity(state: GameState): readonly CopilotCardRow[] {
  const active = state.minigames.active;
  if (active === null) return [];
  const title = presentationOf(active.kind)?.title ?? active.kind;
  return [
    { label: 'Minigame', value: `${title} (${active.kind})` },
    state.minigames.pendingResult
      ? { label: 'Result', value: 'Held. Say "acknowledge result" to settle it.' }
      : { label: 'd100 assist', value: 'Available. Say "roll" to take it instead of playing.' },
  ];
}

/** The rows only this screen has: each phase names its own, so the record must cover them all. */
const ACTIVITY: Record<GamePhase, (state: GameState) => readonly CopilotCardRow[]> = {
  INSTALL_GATE: noActivity,
  STAR_SYSTEM_HUB: noActivity,
  SPACEPORT_WELCOME: noActivity,
  SPACEPORT_MARKET: noActivity,
  SPACEPORT_JOB_BOARD: noActivity,
  SPACEPORT_BANK: noActivity,
  IN_TRANSIT: transitActivity,
  PIRATE_LOSS: noActivity,
  ORBITING_BODY: orbitActivity,
  MINIGAME: minigameActivity,
  LANDED_MINING: miningActivity,
  END_GAME: noActivity,
};

function activityRows(state: GameState): readonly CopilotCardRow[] {
  return ACTIVITY[state.gamePhase](state);
}

/** One row per launched probe: its tier, launch heading and the time to its next system. */
function probeFlightRows(state: GameState): readonly CopilotCardRow[] {
  if (state.activeProbes.length === 0) return [];
  const flights = state.activeProbes.map(
    (probe) =>
      `${PROBE_SPECS[probe.tierId].name} ${probe.direction}, next system in ${countdownText(probe.legRemainingSeconds)}`
  );
  return [{ label: 'In flight', value: flights.join('; ') }];
}

function planStatus(state: GameState): CopilotPlan {
  const rows: CopilotCardRow[] = [
    { label: 'Screen', value: phaseLabel(state) },
    { label: 'Location', value: locationValue(state) },
    ...activityRows(state),
    { label: 'Credits', value: `${formatCredits(state.credits)} CR` },
    {
      label: 'Energy',
      value: `${formatWholeNumber(state.currentEnergy)} / ${formatWholeNumber(state.maxEnergy)} EN`,
    },
    ...(SHOWS_ROUTE[state.gamePhase] ? [{ label: 'Route', value: routeLine(state) }] : []),
    { label: 'Cargo', value: cargoLine(state) },
    { label: 'Probes', value: probeLine(state) },
    ...probeFlightRows(state),
    { label: 'Codex', value: `${state.discoveredElementIds.length} / ${TOTAL_CODEX_ELEMENTS}` },
  ];
  return readOnlyPlan('Report ship status', {
    text: 'Ship status:',
    card: { title: 'Ship status', rows },
  });
}

/** Where the ship is right now: the system and screen, or the transit leg. */
export function planWhere(state: GameState): CopilotPlan {
  const place = systemNameOf(state, state.currentLocationId);
  const hop = state.activeHop;
  const text = hop
    ? `In transit from ${systemNameOf(state, hop.fromNodeId)} to ${systemNameOf(state, hop.toNodeId)} (${Math.ceil(hop.remainingSeconds)}s left).`
    : `You are in ${place} on the ${phaseLabel(state)} screen.`;
  return readOnlyPlan('Report current location', { text });
}

function planEnergy(state: GameState): CopilotPlan {
  const summary = routeSummaryOf(state);
  const energy = `Energy: ${formatWholeNumber(state.currentEnergy)} / ${formatWholeNumber(state.maxEnergy)} EN.`;
  const route =
    summary.legs.length === 0
      ? 'No route plotted.'
      : `Route needs ${formatWholeNumber(summary.totalEnergyCost)} EN (${summary.canAfford ? 'affordable' : `short by ${formatEnergyNeeded(summary.energyShortfall)} EN`}).`;
  return readOnlyPlan('Report Energy', { text: `${energy} ${route}` });
}

const ENERGY_LOG_LIMIT = 5;

/** Energy a flown hop between two visited systems cost, from the lane they flew. */
function hopEnergyOf(state: GameState, fromId: string, toId: string): number | null {
  const edge = state.universeEdges.find(
    (candidate) =>
      (candidate.sourceId === fromId && candidate.targetId === toId) ||
      (candidate.sourceId === toId && candidate.targetId === fromId)
  );
  return edge ? getEdgeTravelMetrics(edge.distanceLY).energyCost : null;
}

/**
 * The most recent warp travel that spent Energy, newest first: the hop in flight (its
 * Energy was spent at departure), then hops between visited systems in arrival order.
 */
function energyTravelLines(state: GameState): readonly string[] {
  const lines: string[] = [];
  if (state.activeHop) {
    const { activeHop } = state;
    lines.push(
      `Warp ${systemNameOf(state, activeHop.fromNodeId)} → ${systemNameOf(state, activeHop.toNodeId)}: -${formatWholeNumber(activeHop.energyCost)} EN (in transit)`
    );
  }
  const visited = state.visitedSystemIds;
  for (let index = visited.length - 1; index >= 1 && lines.length < ENERGY_LOG_LIMIT; index--) {
    const fromId = visited[index - 1] ?? '';
    const toId = visited[index] ?? '';
    const cost = hopEnergyOf(state, fromId, toId);
    if (cost !== null)
      lines.push(
        `Warp ${systemNameOf(state, fromId)} → ${systemNameOf(state, toId)}: -${formatWholeNumber(cost)} EN`
      );
  }
  return lines;
}

/** Recent travel energy use (`list energy`), routed before the info switch. */
export function planEnergyLog(state: GameState): CopilotPlan {
  const lines = energyTravelLines(state);
  const body =
    lines.length === 0
      ? 'No warp travel recorded yet. Warp spends Energy at departure.'
      : ['Recent travel energy use:', ...lines.map((line) => `• ${line}`)].join('\n');
  return readOnlyPlan('List recent travel energy use', {
    text: `Energy: ${formatWholeNumber(state.currentEnergy)} / ${formatWholeNumber(state.maxEnergy)} EN.\n${body}`,
  });
}

function planCodex(state: GameState): CopilotPlan {
  const found = state.discoveredElementIds.length;
  return readOnlyPlan('Report Codex progress', {
    text: `Codex: ${found} / ${TOTAL_CODEX_ELEMENTS} elements discovered. Open the Goals tab to see the full Periodic Table.`,
  });
}

function planGoals(state: GameState): CopilotPlan {
  const model = selectAchievementsViewModel(toMilestoneSnapshot(state));
  const progress = `${model.unlockedCount} / ${model.totalCount} milestones unlocked.`;
  const next = model.nextGoal
    ? `Next goal: ${model.nextGoal.spec.title} — ${model.nextGoal.spec.goalDescription}`
    : 'All milestones achieved!';
  return readOnlyPlan('Report goals', { text: `${progress}\n${next}` });
}

function planHelp(
  state: GameState,
  topic: Extract<InfoCommand, { kind: 'help' }>['topic'],
  unknownTopic: string | undefined
): CopilotPlan {
  return readOnlyPlan('Show help', {
    text: helpText(state, topic, unknownTopic),
    quickPrompts: helpQuickPrompts(state, topic),
  });
}

function planCredits(state: GameState): CopilotPlan {
  return readOnlyPlan('Report credits', { text: `Credits: ${formatCredits(state.credits)} CR.` });
}

function planListMenu(): CopilotPlan {
  const topics = LIST_TOPICS.join(', ');
  return readOnlyPlan('Show what can be listed', {
    text: `I can list: ${topics}. For example: "list cargo".`,
  });
}

/** The reply to "clear"; the chat session clears itself, so the plan changes nothing in the game. */
function planClearChat(): CopilotPlan {
  return readOnlyPlan('Clear the chat', { text: 'Chat cleared.' });
}

function planExport(state: GameState, toFile: boolean): CopilotPlan {
  const file = copilotLogFileName(state.originalSeed);
  return {
    summary: toFile
      ? `Download the session transcript as ${file}`
      : 'Copy the session transcript to the clipboard',
    blocked: null,
    actions: [],
    effect: toFile ? 'download_transcript' : 'copy_transcript',
    reply: {
      // No success claim for a copy: the host appends the outcome once the
      // clipboard write actually resolves.
      text: toFile ? `Downloading ${file}.` : 'Copying this conversation to the clipboard…',
    },
  };
}

/** Resolve one core read-only / export command against `state` (finance reads live in the planner). */
export function planInfoCommand(
  command: Exclude<
    InfoCommand,
    | FinanceCommand
    | { readonly kind: 'element_price' }
    | { readonly kind: 'exits' }
    | { readonly kind: 'energy_log' }
  >,
  state: GameState,
  nowMs?: number
): CopilotPlan {
  switch (command.kind) {
    case 'status':
      return planStatus(state);
    case 'where':
      return planWhere(state);
    case 'cargo':
      return readOnlyPlan('Report cargo', { text: `Cargo: ${cargoLine(state)}.` });
    case 'probes':
      return planProbeSummary(state);
    case 'energy':
      return planEnergy(state);
    case 'codex':
      return planCodex(state);
    case 'goals':
      return planGoals(state);
    case 'help':
      return planHelp(state, command.topic, command.unknownTopic);
    case 'export':
      return planExport(state, false);
    case 'export_file':
      return planExport(state, true);
    case 'local_bodies':
      return planLocalBodies(state);
    case 'body_info':
      return planBodyInfo(state, command.bodyId);
    case 'minables_here':
      return planMinablesHere(state);
    case 'local_moons':
      return planLocalBodies(state, 'moon');
    case 'credits':
      return planCredits(state);
    case 'time':
    case 'date':
      return planClock(command.kind, nowMs);
    case 'list_menu':
      return planListMenu();
    case 'clear_chat':
      return planClearChat();
  }
}

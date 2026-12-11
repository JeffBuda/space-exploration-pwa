/**
 * Read-only reports (`status`, `where`, `cargo`, `energy`, `codex`, `goals`,
 * `help`) and the transcript export commands for the Ship Co-Pilot.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { TOTAL_CODEX_ELEMENTS } from '@/engine/constants';
import { selectAchievementsViewModel, toMilestoneSnapshot } from '@/lib/achievements';
import { formatCredits } from '@/lib/game';
import { PROBE_SPECS, PROBE_TIER_IDS } from '@/lib/probeView';
import { planBodyInfo, planLocalBodies, planMinablesHere } from './copilotLocalInfoPlanner';
import { phaseLabel, readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import { routeSummaryOf } from './copilotRoutePlanner';
import type { CopilotPlan, InfoCommand } from './copilotTypes';
import { formatEnergyNeeded } from './hudFormat';

/** Example phrases shown by `help` and by the "I didn't understand" fallback. */
export const COPILOT_EXAMPLES: readonly string[] = [
  'select <system>',
  'deselect <system> / undo',
  'save route / clear route',
  'tell me about <system>',
  'status / where / cargo / probes / energy',
  'codex / goals',
  'warp / abort',
  'scan / orbit <body> / land / takeoff',
  'mine <element>',
  'port / market',
  'buy 3 <element> / sell 3 <element>',
  'buy 2 recon probes',
  'list contracts / show my contracts / sort contracts by payout',
  'accept contract 1 / complete delivery',
  'probe recon NE',
  'copy chat log / export --file',
  'who are you / how do I win / what should I do',
];

/** File name of the downloadable transcript for a run seed. */
export function copilotLogFileName(seed: string): string {
  return `copilot-log-${seed.replace(/[^A-Za-z0-9_-]+/g, '_')}.txt`;
}

function cargoLine(state: GameState): string {
  const entries = Object.entries(state.cargo).filter(([, quantity]) => quantity > 0);
  if (entries.length === 0) return 'Hold empty';
  return entries.map(([symbol, quantity]) => `${symbol} × ${quantity}`).join(', ');
}

/** "Recon Probe × 2, Survey Probe × 0 (1 in flight)": what is on board and what is flying. */
function probeLine(state: GameState): string {
  const owned = PROBE_TIER_IDS.map(
    (tierId) => `${PROBE_SPECS[tierId].name} × ${state.probes[tierId]}`
  );
  const flying = state.activeProbes.length;
  return `${owned.join(', ')} (${flying} in flight)`;
}

function routeLine(state: GameState): string {
  if (state.activeRoute.length === 0) return 'None plotted';
  const names = state.activeRoute.map((id) => systemNameOf(state, id));
  return `${systemNameOf(state, state.currentLocationId)} → ${names.join(' → ')}`;
}

function planStatus(state: GameState): CopilotPlan {
  const rows = [
    { label: 'Screen', value: phaseLabel(state) },
    { label: 'Location', value: systemNameOf(state, state.currentLocationId) },
    { label: 'Credits', value: `${formatCredits(state.credits)} CR` },
    { label: 'Energy', value: `${Math.floor(state.currentEnergy)} / ${state.maxEnergy} EN` },
    { label: 'Route', value: routeLine(state) },
    { label: 'Cargo', value: cargoLine(state) },
    { label: 'Probes', value: probeLine(state) },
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

function planProbes(state: GameState): CopilotPlan {
  return readOnlyPlan('Report probe inventory', {
    text: `Probes: ${probeLine(state)}. Buy more in the spaceport market; launch with "probe recon NE".`,
  });
}

function planEnergy(state: GameState): CopilotPlan {
  const summary = routeSummaryOf(state);
  const energy = `Energy: ${Math.floor(state.currentEnergy)} / ${state.maxEnergy} EN.`;
  const route =
    summary.legs.length === 0
      ? 'No route plotted.'
      : `Route needs ${summary.totalEnergyCost} EN (${summary.canAfford ? 'affordable' : `short by ${formatEnergyNeeded(summary.energyShortfall)} EN`}).`;
  return readOnlyPlan('Report Energy', { text: `${energy} ${route}` });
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

function planHelp(): CopilotPlan {
  const lines = COPILOT_EXAMPLES.map((example) => `• ${example}`);
  return readOnlyPlan('Show the command list', {
    text: ['I understand these commands:', ...lines, 'I always ask before acting.'].join('\n'),
  });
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

/** Resolve one read-only / export command against `state`. */
export function planInfoCommand(command: InfoCommand, state: GameState): CopilotPlan {
  switch (command.kind) {
    case 'status':
      return planStatus(state);
    case 'where':
      return planWhere(state);
    case 'cargo':
      return readOnlyPlan('Report cargo', { text: `Cargo: ${cargoLine(state)}.` });
    case 'probes':
      return planProbes(state);
    case 'energy':
      return planEnergy(state);
    case 'codex':
      return planCodex(state);
    case 'goals':
      return planGoals(state);
    case 'help':
      return planHelp();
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
  }
}

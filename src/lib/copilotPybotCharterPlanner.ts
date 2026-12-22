/**
 * Charter launch and standing-orders planning for StarBot AutoPylot (`pybot_launch_charter`,
 * `pybot_orders`). Split from `copilotPybotPlanner.ts` to stay within the module line budget.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';
import { actionPlan, blockedPlan, plural } from './copilotPlanSupport';
import type { PybotCommand } from './copilotPybotTypes';
import type { CopilotPlan } from './copilotTypes';
import {
  AUTOPYLOT_OBJECTIVE_LABELS,
  buildCharterLaunchMemory,
  buildOrdersMemoryPatch,
  readOrdersFromMemory,
  type AutoPylotStandingOrders,
} from './pybotCharterConfig';
import {
  AUTOBOT_SURVEY_CHARTER_ID,
  STARTER_SCRIPTS,
  getPyBotLibrarySnapshot,
} from './pybotLibrary';
import { checkPyBotScript, seedPyBotRng } from './pybotRuntime';

function describeLaunch(
  launch: Extract<PybotCommand, { kind: 'pybot_launch_charter' }>['launch'],
  state: GameState
): string {
  switch (launch.objective) {
    case 'SURVEY_SYSTEMS':
      return `Survey ${plural(launch.targetSystemCount ?? 3, 'system')}`;
    case 'SCAN_CURRENT_SYSTEM':
      return 'Scan current system';
    case 'SCAN_LOCAL_BODIES':
      return launch.orders?.bodyFilter === 'PLANETS_ONLY'
        ? 'Scan local planets'
        : 'Scan local bodies';
    case 'ROUTE_AND_SCAN': {
      const targetId = launch.targetSystemId ?? '';
      const name = lookup(state.universeNodes, targetId)?.name ?? targetId;
      return `Route to ${name} and scan`;
    }
  }
}

function describeOrdersChange(
  change: Partial<AutoPylotStandingOrders>,
  after: AutoPylotStandingOrders
): string {
  const parts: string[] = [];
  if (change.minEnergyReserve !== undefined) {
    parts.push(`energy reserve ${after.minEnergyReserve} EN`);
  }
  if (change.maxHops !== undefined) parts.push(`max hops ${after.maxHops}`);
  if (change.scanSystems !== undefined) {
    parts.push(`scan systems ${after.scanSystems ? 'on' : 'off'}`);
  }
  if (change.scanBodies !== undefined) {
    parts.push(`scan bodies ${after.scanBodies ? 'on' : 'off'}`);
  }
  if (change.bodyFilter !== undefined) {
    parts.push(after.bodyFilter === 'PLANETS_ONLY' ? 'planets only' : 'all bodies');
  }
  if (change.stopOnSafeBody !== undefined) {
    parts.push(`stop on safe body ${after.stopOnSafeBody ? 'on' : 'off'}`);
  }
  if (change.stopOnUnsafeBody !== undefined) {
    parts.push(`stop on unsafe body ${after.stopOnUnsafeBody ? 'on' : 'off'}`);
  }
  if (change.allowMinigameD100 !== undefined) {
    parts.push(`d100 assist ${after.allowMinigameD100 ? 'on' : 'off'}`);
  }
  return parts.join(', ') || 'standing orders updated';
}

export function planLaunchCharter(
  command: Extract<PybotCommand, { kind: 'pybot_launch_charter' }>,
  state: GameState
): CopilotPlan {
  const goal = describeLaunch(command.launch, state);
  const summary = `Launch AutoPylot charter: ${goal}`;
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') {
    return blockedPlan(summary, 'AutoPylot cannot be launched on this screen.');
  }
  const script =
    getPyBotLibrarySnapshot().find((entry) => entry.id === AUTOBOT_SURVEY_CHARTER_ID) ??
    STARTER_SCRIPTS[0];
  const checked = checkPyBotScript(script.source);
  if (!checked.ok) {
    return blockedPlan(
      summary,
      `AutoPylot script “${script.name}” has Check errors. Fix it or reset it to default in the PyBot tab.`
    );
  }
  const initialMemory = buildCharterLaunchMemory(
    state.pybot.memory,
    command.launch,
    state.maxEnergy
  );
  const objectiveLabel = AUTOPYLOT_OBJECTIVE_LABELS[command.launch.objective];
  return actionPlan(
    state,
    summary,
    [
      {
        type: 'PYBOT_ACTIVATE',
        payload: {
          scriptId: script.id,
          scriptName: script.name,
          source: script.source,
          languageVersion: script.languageVersion,
          initialMemory,
          rng: seedPyBotRng(state.originalSeed),
        },
      },
    ],
    () => ({
      text: `AutoPylot charter started: ${goal}.`,
      card: {
        title: 'AutoPylot Charter',
        rows: [
          { label: 'Objective', value: objectiveLabel },
          { label: 'Script', value: script.name },
          { label: 'Goal', value: goal },
        ],
      },
    })
  );
}

export function planOrders(
  command: Extract<PybotCommand, { kind: 'pybot_orders' }>,
  state: GameState
): CopilotPlan {
  const patch = buildOrdersMemoryPatch(state.pybot.memory, command.orders, state.maxEnergy);
  const updated = readOrdersFromMemory(patch, state.maxEnergy);
  const detail = describeOrdersChange(command.orders, updated);
  const summary = `Update AutoPylot orders (${detail})`;
  return actionPlan(state, summary, [{ type: 'PYBOT_PATCH_MEMORY', payload: { patch } }], () => ({
    text: `AutoPylot standing orders updated: ${detail}.`,
  }));
}

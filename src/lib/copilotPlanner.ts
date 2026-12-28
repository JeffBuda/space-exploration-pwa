/**
 * Single entry point that resolves any Ship Co-Pilot command to a plan against the
 * current game state. Route/telemetry, read-only, onboarding and gameplay commands each
 * live in their own planner module; this only routes by command kind.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { isPybotCommand, planPybotCommand } from './copilotPybotPlanner';
import { planContractCommand } from './copilotContractPlanner';
import { planExits } from './copilotExits';
import { planFlightCommand } from './copilotFlightPlanner';
import { planEnergyLog, planInfoCommand } from './copilotInfoPlanner';
import { planFinanceCommand } from './copilotFinancePlanner';
import { planColonyCommand, isColonyCommand } from './copilotColonyPlanner';
import { isDebugCommand, planDebugCommand } from './copilotDebugPlanner';
import { isHackCommand, planHackCommand } from './copilotHackPlanner';
import { planLoanCommand } from './copilotLoanPlanner';
import { planInspectCommand } from './copilotInspectPlanner';
import { planElementPrice } from './copilotPricePlanner';
import { planProbeDetail } from './copilotProbePlanner';
import { planProbeList } from './copilotProbeListPlanner';
import { isOnboardingCommand, planOnboardingCommand } from './copilotOnboardingPlanner';
import { planRouteCommand } from './copilotRoutePlanner';
import type {
  ContractCommand,
  CopilotCommand,
  CopilotPlan,
  FinanceCommand,
  InfoCommand,
  LoanCommand,
  InspectCommand,
  RouteCommand,
} from './copilotTypes';
import type { ProbeDetailCommand } from './copilotProbeTypes';

const ROUTE_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'select',
  'deselect',
  'info',
  'undo',
  'save_route',
  'load_route',
  'clear_route',
  'route_list',
  'chart',
  'systems',
  'nav',
  'next_hops',
  'lanes',
  'new_course',
]);

const INFO_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'status',
  'where',
  'cargo',
  'probes',
  'energy',
  'energy_log',
  'codex',
  'goals',
  'help',
  'export',
  'export_file',
  'local_bodies',
  'local_moons',
  'body_info',
  'element_price',
  'minables_here',
  'credits',
  'credits_log',
  'expenses',
  'income',
  'finances',
  'time',
  'date',
  'list_menu',
  'exits',
  'clear_chat',
]);

function isRouteCommand(command: CopilotCommand): command is RouteCommand {
  return ROUTE_KINDS.has(command.kind);
}

function isInfoCommand(command: CopilotCommand): command is InfoCommand {
  return INFO_KINDS.has(command.kind);
}

function isFinanceCommand(command: InfoCommand): command is FinanceCommand {
  return (
    command.kind === 'expenses' ||
    command.kind === 'income' ||
    command.kind === 'finances' ||
    command.kind === 'credits_log'
  );
}

const INSPECT_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set(['inspect']);

function isInspectCommand(command: CopilotCommand): command is InspectCommand {
  return INSPECT_KINDS.has(command.kind);
}

function isProbeDetailCommand(command: CopilotCommand): command is ProbeDetailCommand {
  return command.kind === 'probe_detail';
}

const CONTRACT_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'contracts_available',
  'contracts_active',
  'contract_info',
  'contract_accept',
  'contract_complete',
  'contract_accept_check',
  'contract_complete_check',
]);

const LOAN_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'loans',
  'bank_open',
  'bank_leave',
  'loan_take',
  'loan_payoff',
]);

function isLoanCommand(command: CopilotCommand): command is LoanCommand {
  return LOAN_KINDS.has(command.kind);
}

function isContractCommand(command: CopilotCommand): command is ContractCommand {
  return CONTRACT_KINDS.has(command.kind);
}

/**
 * What `command` would do right now: the interpretation, the guard, the actions. `nowMs` is the
 * injected wall clock; only the `time` and `date` replies read it.
 */
export function planCopilotCommand(
  command: CopilotCommand,
  state: GameState,
  nowMs?: number
): CopilotPlan {
  if (isRouteCommand(command)) return planRouteCommand(command, state);
  if (isInfoCommand(command) && isFinanceCommand(command))
    return planFinanceCommand(command, state);
  if (isColonyCommand(command)) return planColonyCommand(command, state);
  if (isHackCommand(command)) return planHackCommand(command, state);
  if (isDebugCommand(command)) return planDebugCommand(command, state, nowMs);
  if (command.kind === 'element_price') return planElementPrice(command, state);
  if (command.kind === 'exits') return planExits(state);
  if (command.kind === 'energy_log') return planEnergyLog(state);
  if (isInfoCommand(command)) return planInfoCommand(command, state, nowMs);
  if (isInspectCommand(command)) return planInspectCommand(command, state);
  if (isProbeDetailCommand(command)) return planProbeDetail(command, state);
  if (command.kind === 'probe_list') return planProbeList(command, state);
  if (isOnboardingCommand(command)) return planOnboardingCommand(command, state);
  if (isLoanCommand(command)) return planLoanCommand(command, state);
  if (isContractCommand(command)) return planContractCommand(command, state);
  if (isPybotCommand(command)) return planPybotCommand(command, state);
  return planFlightCommand(command, state);
}

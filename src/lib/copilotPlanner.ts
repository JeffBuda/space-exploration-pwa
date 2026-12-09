/**
 * Single entry point that resolves any Ship Co-Pilot command to a plan against the
 * current game state. Route/telemetry, read-only, onboarding and gameplay commands each
 * live in their own planner module; this only routes by command kind.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { planFlightCommand } from './copilotFlightPlanner';
import { planInfoCommand } from './copilotInfoPlanner';
import { isOnboardingCommand, planOnboardingCommand } from './copilotOnboardingPlanner';
import { planRouteCommand } from './copilotRoutePlanner';
import { planSayCommand } from './copilotSayCommand';
import type {
  CopilotCommand,
  CopilotPlan,
  ImmediateCommand,
  InfoCommand,
  RouteCommand,
} from './copilotTypes';

const ROUTE_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'select',
  'deselect',
  'info',
  'undo',
  'save_route',
  'clear_route',
]);

const INFO_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'status',
  'where',
  'cargo',
  'probes',
  'energy',
  'codex',
  'goals',
  'help',
  'export',
  'export_file',
]);

function isRouteCommand(command: CopilotCommand): command is RouteCommand {
  return ROUTE_KINDS.has(command.kind);
}

function isInfoCommand(command: CopilotCommand): command is InfoCommand {
  return INFO_KINDS.has(command.kind);
}

/** True for replies given at once, with no confirmation step. */
export function isImmediateCommand(command: CopilotCommand): command is ImmediateCommand {
  return isOnboardingCommand(command) || command.kind === 'say';
}

/** What `command` would do right now: the interpretation, the guard, the actions. */
export function planCopilotCommand(command: CopilotCommand, state: GameState): CopilotPlan {
  if (isRouteCommand(command)) return planRouteCommand(command, state);
  if (isInfoCommand(command)) return planInfoCommand(command, state);
  if (isOnboardingCommand(command)) return planOnboardingCommand(command, state);
  if (command.kind === 'say') return planSayCommand(command);
  return planFlightCommand(command, state);
}

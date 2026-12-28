import type { CopilotSession } from '@/lib/copilotTypes';

/** The phrases of the plan waiting for a yes, or an empty list when no plan is pending. */
export function pendingPlanSteps(session: CopilotSession): readonly string[] {
  const command = session.pending?.command;
  return command?.kind === 'plan_run' ? command.steps : [];
}

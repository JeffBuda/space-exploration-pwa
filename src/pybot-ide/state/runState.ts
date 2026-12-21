import type { RunSummary, StepSessionResult, TrialOutcome } from '../sim/session';

export function trialSummary(outcome: TrialOutcome): RunSummary {
  if (outcome.status === 'check-error') {
    return {
      mode: 'trial',
      status: 'check-error',
      commandText: '',
      actionTypes: [],
      usage: null,
      fault: null,
      diagnostics: outcome.diagnostics,
    };
  }
  return {
    mode: 'trial',
    status: outcome.status,
    commandText: outcome.commandText,
    actionTypes: outcome.plannedActions.map((a) => a.type),
    usage: outcome.usage,
    fault: outcome.fault,
    diagnostics: [],
  };
}

export function stepSummary(result: StepSessionResult): RunSummary {
  return {
    mode: 'step',
    status: result.status,
    commandText: result.commandText,
    actionTypes: result.plannedActions.map((a) => a.type),
    usage: result.usage,
    fault: result.fault,
    diagnostics: result.diagnostics,
  };
}

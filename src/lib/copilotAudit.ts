/**
 * StarBot audit entries: one per submitted clause, naming the typed text, the engine
 * command it mapped to (or the error), and the classifier telemetry. The pure session
 * attaches them to its steps; the host hook appends them to the StarBot Debug log.
 */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from './copilotPlanner';
import { isReadOnlyCommand } from './copilotReadOnly';
import type { ConversationOption } from './copilotConversation';
import type {
  CopilotCommand,
  CopilotStep,
  ParsedCopilotProposal,
  ProposalAudit,
  StarbotAuditEntry,
} from './copilotTypes';

/** A clause the parser turned into a command, with the condition that gates it. */
export interface Action {
  readonly text: string;
  readonly condition: string | null;
  readonly command: CopilotCommand;
  readonly readOnly: boolean;
  readonly options: readonly ConversationOption[];
  readonly audit?: ProposalAudit;
}

/** One compound clause after reading. Only `action`, `failed` and `refused` came from a verb. */
export type Item =
  | { readonly kind: 'noise' }
  | { readonly kind: 'unknown'; readonly text: string }
  | {
      readonly kind: 'refused';
      readonly text: string;
      readonly note: string;
      readonly audit?: ProposalAudit;
    }
  | {
      readonly kind: 'failed';
      readonly text: string;
      readonly note: string;
      readonly options: readonly ConversationOption[];
      readonly audit?: ProposalAudit;
    }
  | { readonly kind: 'limit'; readonly amount: number }
  | {
      readonly kind: 'exclusion';
      readonly text: string;
      readonly targets: readonly { readonly id: string; readonly label: string }[];
    }
  | { readonly kind: 'action'; readonly action: Action };

export function telemetryOf(
  audit: ProposalAudit | undefined
): Pick<StarbotAuditEntry, 'selectedIntentId' | 'selectionPath' | 'score' | 'resolvedVia'> {
  return {
    selectedIntentId: audit?.selectedIntentId ?? null,
    selectionPath: audit?.selectionPath ?? null,
    score: audit?.score ?? null,
    resolvedVia: audit?.resolvedVia ?? null,
  };
}

/** The StarBot Debug log entry for one parsed clause: what was typed, mapped to what. */
export function auditEntryFor(
  proposal: ParsedCopilotProposal,
  state: GameState,
  nowMs: number
): StarbotAuditEntry {
  if (proposal.command === null) {
    return {
      inputText: proposal.clause,
      commandKind: null,
      engineActions: [],
      error: proposal.rejection ?? 'No command matched.',
      readOnly: false,
      ...telemetryOf(proposal.audit),
    };
  }
  const plan = planCopilotCommand(proposal.command, state, nowMs);
  const error = proposal.rejection ?? plan.blocked;
  return {
    inputText: proposal.clause,
    commandKind: proposal.command.kind,
    engineActions: error === null ? plan.actions : [],
    error,
    readOnly: isReadOnlyCommand(proposal.command),
    ...telemetryOf(proposal.audit),
  };
}

export function unparsedEntry(input: string): StarbotAuditEntry {
  return {
    inputText: input,
    commandKind: null,
    engineActions: [],
    error: 'No command matched.',
    readOnly: false,
    ...telemetryOf(undefined),
  };
}

/** The entry for a line a speech act kept from executing: mapped, but not run. */
export function speechActEntry(
  proposal: ParsedCopilotProposal | null,
  input: string,
  speechAct: string,
  state: GameState,
  nowMs: number
): StarbotAuditEntry {
  const error = `Not executed (${speechAct.toLowerCase()} speech act).`;
  if (proposal === null) return { ...unparsedEntry(input), error };
  return {
    ...auditEntryFor(proposal, state, nowMs),
    inputText: input,
    engineActions: [],
    error: proposal.rejection ?? error,
  };
}

const CONTRACT_AUDIT_INTENT: Readonly<Record<string, string>> = {
  contracts_available: 'list_contracts',
  contracts_active: 'list_active_contracts',
  contract_info: 'inspect_contract',
  contract_accept: 'accept_contract',
  contract_complete: 'complete_contract',
  contract_accept_check: 'check_contract_accept',
  contract_complete_check: 'check_contract_complete',
};

/** Pre-parser audit telemetry for a contract-detector proposal, by command kind. */
export function contractAuditFor(commandKind: string | null): ProposalAudit {
  return {
    selectedIntentId:
      commandKind === null ? null : (lookup(CONTRACT_AUDIT_INTENT, commandKind) ?? null),
    selectionPath: 'pre_parser',
    score: null,
    resolvedVia: 'exact',
  };
}

const LOAN_AUDIT_INTENT: Readonly<Record<string, string>> = {
  loans: 'list_loans',
  loan_take: 'take_loan',
  loan_payoff: 'payoff_loan',
};

/** Pre-parser audit telemetry for a loan-detector proposal, by command kind. */
export function loanAuditFor(commandKind: string | null): ProposalAudit {
  return {
    selectedIntentId:
      commandKind === null ? null : (lookup(LOAN_AUDIT_INTENT, commandKind) ?? null),
    selectionPath: 'pre_parser',
    score: null,
    resolvedVia: 'exact',
  };
}

/** The entry for one submitted line: the typed input, mapped through its proposal. */
export function entryForLine(
  proposal: ParsedCopilotProposal | null,
  input: string,
  state: GameState,
  nowMs: number
): StarbotAuditEntry {
  return proposal === null
    ? unparsedEntry(input)
    : { ...auditEntryFor(proposal, state, nowMs), inputText: input };
}

/** The parse as the transcript records it: the interpretation, plus why it was refused. */
export function describeProposal(proposal: ParsedCopilotProposal): string {
  if (proposal.rejection === null) return proposal.summary;
  return proposal.summary
    ? `${proposal.summary} (blocked: ${proposal.rejection})`
    : proposal.rejection;
}

export function withAudit(step: CopilotStep, entry: StarbotAuditEntry): CopilotStep {
  return { ...step, auditEntries: [entry] };
}

/** The StarBot Debug log entry for one compound clause, or null when it carries no command. */
export function auditEntryOf(
  item: Item,
  state: GameState,
  nowMs: number | undefined
): StarbotAuditEntry | null {
  if (item.kind === 'action') {
    const plan = planCopilotCommand(item.action.command, state, nowMs);
    return {
      inputText: item.action.text,
      commandKind: item.action.command.kind,
      engineActions: plan.blocked === null ? plan.actions : [],
      error: plan.blocked,
      readOnly: item.action.readOnly,
      ...telemetryOf(item.action.audit),
    };
  }
  if (item.kind === 'failed' || item.kind === 'refused') {
    return {
      inputText: item.text,
      commandKind: null,
      engineActions: [],
      error: item.note,
      readOnly: false,
      ...telemetryOf(item.audit),
    };
  }
  if (item.kind === 'unknown') {
    return {
      inputText: item.text,
      commandKind: null,
      engineActions: [],
      error: `I didn't catch “${item.text}” as a command.`,
      readOnly: false,
      ...telemetryOf(undefined),
    };
  }
  return null;
}

/**
 * Shared types for the Ship Co-Pilot: the commands the deterministic parser can
 * recognize, the plan a command resolves to against the current game state, and
 * the reply shown in chat. Pure types — no runtime code.
 */
import type { GameAction, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';

/** Nav-map route and telemetry commands. `route_list`, `chart` and `systems` only read the map. */
export type RouteCommand =
  | {
      readonly kind:
        'save_route' | 'load_route' | 'clear_route' | 'undo' | 'route_list' | 'chart' | 'systems';
    }
  | { readonly kind: 'select' | 'deselect' | 'info'; readonly systemId: string };

/** A `help` drill-down topic. `overview` (the default) shows only what fits the current screen. */
export type HelpTopic =
  'overview' | 'navigation' | 'scan-mine' | 'market' | 'probes' | 'contracts' | 'ship' | 'all';

/** Read-only reports plus the transcript export and local-inspection commands. */
export type InfoCommand =
  | { readonly kind: 'help'; readonly topic?: HelpTopic; readonly unknownTopic?: string }
  | {
      readonly kind:
        | 'status'
        | 'where'
        | 'cargo'
        | 'probes'
        | 'energy'
        | 'codex'
        | 'goals'
        | 'export'
        | 'export_file'
        | 'local_bodies'
        | 'local_moons'
        | 'minables_here'
        | 'credits'
        | 'time'
        | 'date'
        | 'list_menu'
        | 'clear_chat';
    }
  | { readonly kind: 'exits' }
  | { readonly kind: 'energy_log' }
  | { readonly kind: 'body_info'; readonly bodyId: string }
  | { readonly kind: 'element_price'; readonly symbol: string; readonly systemId?: string }
  | FinanceCommand;

/** The finance reads, planned apart from the core info switch (complexity budget). */
export type FinanceCommand =
  | { readonly kind: 'expenses' }
  | { readonly kind: 'income' }
  | { readonly kind: 'finances' }
  | { readonly kind: 'credits_log' };

/** The part of a system the player asks about: its planets, its space base, its jobs or its market. */
export type InspectAspect = 'planets' | 'base' | 'contracts' | 'market';

/** Read-only inspection of one aspect of a charted system. */
export interface InspectCommand {
  readonly kind: 'inspect';
  readonly systemId: string;
  readonly aspect: InspectAspect;
}

/** The part of one flying probe the player asks about. */
export type ProbeAspect = 'status' | 'findings' | 'route' | 'range';

/**
 * Read-only drill-down into one flying probe. `index` is 1-based in flight order (the order of
 * `GameState.activeProbes`, the numbers the probe summary shows). `null` is "this probe", which
 * the planner resolves against the probes in flight.
 */
export interface ProbeDetailCommand {
  readonly kind: 'probe_detail';
  readonly index: number | null;
  readonly aspect: ProbeAspect;
}

/** Phase-aware gameplay commands. */
export type FlightCommand =
  | {
      readonly kind:
        | 'warp'
        | 'scan'
        | 'leave'
        | 'land'
        | 'takeoff'
        | 'port'
        | 'market'
        | 'start'
        | 'undock'
        | 'back'
        | 'continue';
    }
  | { readonly kind: 'abort' }
  | { readonly kind: 'roll' }
  | { readonly kind: 'acknowledge_result' }
  | { readonly kind: 'continue_endless' | 'new_run' | 'play_cargo_snag' }
  | { readonly kind: 'orbit'; readonly bodyId: string }
  /** Chart one unscanned frontier system (revealing its neighbours); no id means "the frontier". */
  | { readonly kind: 'scan_frontier'; readonly systemId?: string }
  | { readonly kind: 'wait'; readonly seconds?: number }
  | { readonly kind: 'mine'; readonly symbol: string }
  | { readonly kind: 'buy' | 'sell'; readonly symbol: string; readonly quantity: number }
  | { readonly kind: 'buy_probe'; readonly tierId: ProbeTierId; readonly quantity: number }
  | {
      readonly kind: 'probe';
      readonly tierId: ProbeTierId;
      readonly direction: ProbeDirection;
    };

/** Topics the "how do I…" guidance can answer. `next` is the generic "what should I do". */
export type HowToTopic = 'scan' | 'mine' | 'warp' | 'trade' | 'route' | 'contracts' | 'next';

/** Spaceport contract (Job Board) filter for a search over the port listings. */
export interface ContractFilter {
  readonly kind?: 'passenger' | 'element_supply';
  readonly destinationSystemId?: string;
  readonly maxHops?: number;
  readonly distanceTier?: 'local' | 'mid_range' | 'epic';
  readonly elementSymbol?: string;
  readonly minPayout?: number;
  readonly maxDeposit?: number;
  readonly affordableOnly?: boolean;
  readonly noDeadlineOnly?: boolean;
  readonly maxTimeLimitSeconds?: number;
}

/** Deterministic ordering for a contract listing. */
export interface ContractSort {
  readonly key: 'payout' | 'deposit' | 'hops' | 'deadline';
  readonly direction: 'asc' | 'desc';
}

/**
 * Spaceport bank loan commands. `offerIndex` and `index` are 1-based in the
 * order the `loans` reply lists offers and active loans; payoff `all` settles
 * every active loan. The planner resolves indices to ids against live state.
 */
export type LoanCommand =
  | { readonly kind: 'loans' }
  | { readonly kind: 'loan_take'; readonly offerIndex: number }
  | { readonly kind: 'loan_payoff'; readonly index: number | 'all' };

/** Spaceport contract commands: read-only lists/checks plus accept and turn-in. */
export type ContractCommand =
  | {
      readonly kind: 'contracts_available';
      readonly filter?: ContractFilter;
      readonly sort?: ContractSort;
    }
  | { readonly kind: 'contracts_active' }
  | {
      readonly kind: 'contract_info';
      readonly contractId: string;
      readonly source: 'available' | 'active';
    }
  | { readonly kind: 'contract_accept'; readonly contractId: string }
  | { readonly kind: 'contract_complete'; readonly contractId: string }
  | { readonly kind: 'contract_accept_check'; readonly contractId: string }
  | { readonly kind: 'contract_complete_check'; readonly contractId: string };

/**
 * Onboarding questions: StarBot's identity, the win condition, the live location and
 * phase-aware how-to guidance. Read-only, so they are answered without confirmation.
 */
export type OnboardingCommand =
  | { readonly kind: 'identity' | 'win' | 'location' }
  | { readonly kind: 'howto'; readonly topic: HowToTopic }
  | { readonly kind: 'advice'; readonly ask: AdviceAsk };

/**
 * How a player asked for advice. `hint` ("I'm stuck", "give me a hint") starts gentle and
 * grows more specific when asked again; `next` ("what should I do next?") asks for the move.
 */
export type AdviceAsk = 'hint' | 'next';

/** From a broad direction to a concrete move the player can say. */
export type HintLevel = 'gentle' | 'specific' | 'explicit';

/** One piece of advice. `topic` names what it is about, so a repeat can tell it is the same. */
export interface CopilotHint {
  readonly topic: string;
  readonly level: HintLevel;
  readonly text: string;
  readonly rationale?: string;
  /** A phrase the player could type. The chat checks it with the parser before offering it. */
  readonly suggestedUtterance?: string;
}

/**
 * Read-only advice for the live state. It returns text and never an engine action, and it
 * names only what the player has discovered. `null` means it has no useful advice.
 */
export interface CopilotAdvisor {
  readonly getNextHint: (state: Readonly<GameState>, level: HintLevel) => CopilotHint | null;
}

export type ReferenceOutcome =
  | { readonly kind: 'literal' }
  | {
      readonly kind: 'rewritten';
      readonly text: string;
      /** What the Co-Pilot says it took the reference to mean, shown before the reply. */
      readonly echo: string;
      /** True when the rewrite picks from the option list, which then stays current. */
      readonly keepsOptions: boolean;
    }
  | { readonly kind: 'clarify'; readonly question: string };

export interface ExtractedEntity {
  readonly type: EntityType;
  /** The text exactly as typed. */
  readonly rawText: string;
  readonly normalizedText: string;
  readonly value: string | number;
  /** Canonical id the engine can use (system id, element symbol, body id…). */
  readonly canonicalId?: string;
  readonly start: number;
  readonly end: number;
  /** How the mention was resolved. */
  readonly matchedBy: 'exact' | 'prefix' | 'fuzzy' | 'alias' | 'number';
}

export interface EntityExtractionResult {
  readonly entities: ExtractedEntity[];
  /** Mentions that look like entities but could not be resolved. */
  readonly unresolvedMentions: {
    readonly type: EntityType;
    readonly rawText: string;
    readonly start: number;
    readonly end: number;
  }[];
  /** Mentions that matched several candidates or several categories and need disambiguation. */
  readonly ambiguities: {
    readonly type: EntityType;
    readonly rawText: string;
    readonly candidateIds: readonly string[];
  }[];
}

/** A contract pick still outstanding ("which contract?"), answered by a bare reply. */
export interface ContractClarificationDraft {
  readonly action: 'accept' | 'complete' | 'info';
  readonly ids: readonly string[];
}

/** A fully resolved command: every target is already an id/symbol in scope. */
export type CopilotCommand =
  | RouteCommand
  | InfoCommand
  | InspectCommand
  | ProbeDetailCommand
  | FlightCommand
  | OnboardingCommand
  | ContractCommand
  | LoanCommand;

/** A labelled row of a telemetry card. */
export interface CopilotCardRow {
  readonly label: string;
  readonly value: string;
}

/** Structured telemetry shown inside a Co-Pilot bubble. */
export interface CopilotCard {
  readonly title: string;
  readonly rows: readonly CopilotCardRow[];
}

/** What the Co-Pilot says once a command has been executed. */
export interface CopilotReply {
  readonly text: string;
  readonly card?: CopilotCard;
  /** Attach a `[View on Map]` chip that opens the Nav tab. */
  readonly viewOnMap?: boolean;
  /** Complete phrases offered as tappable chips under the reply. */
  readonly quickPrompts?: readonly string[];
}

/** Side effects that only the chat session (not the engine) can perform. */
export type CopilotEffect = 'copy_transcript' | 'download_transcript';

/**
 * What a command would do against a given state. `summary` is the interpretation
 * the player confirms; `actions` are the engine actions dispatched on confirm;
 * `blocked` is deterministic guidance when the command cannot run right now.
 */
export interface CopilotPlan {
  readonly summary: string;
  readonly blocked: string | null;
  readonly actions: readonly GameAction[];
  readonly effect: CopilotEffect | null;
  readonly reply: CopilotReply;
}

export type EntityType = 'system' | 'body' | 'element' | 'quantity' | 'direction' | 'probe_tier';

export interface ExtractedEntity {
  readonly type: EntityType;
  /** The text exactly as typed. */
  readonly rawText: string;
  readonly normalizedText: string;
  readonly value: string | number;
  /** Canonical id the engine can use (system id, element symbol, body id…). */
  readonly canonicalId?: string;
  readonly start: number;
  readonly end: number;
  /** How the mention was resolved. */
  readonly matchedBy: 'exact' | 'prefix' | 'fuzzy' | 'alias' | 'number';
}

export interface EntityExtractionResult {
  readonly entities: ExtractedEntity[];
  /** Mentions that look like entities but could not be resolved. */
  readonly unresolvedMentions: {
    readonly type: EntityType;
    readonly rawText: string;
    readonly start: number;
    readonly end: number;
  }[];
  /** Mentions that matched several candidates or several categories and need disambiguation. */
  readonly ambiguities: {
    readonly type: EntityType;
    readonly rawText: string;
    readonly candidateIds: readonly string[];
  }[];
  /** Targets joined by "or" that the player must choose between. */
  readonly choices: readonly TargetChoice[];
}

/** Two targets joined by "or" ("Tesla or Kepler-186"): the player must say which one. */
export interface TargetChoice {
  readonly first: string;
  readonly second: string;
}

/** How a proposal's intent was picked: the classifier, the verb scan alone, or a pre-parser. */
export type ProposalSelectionPath = 'classifier' | 'verb_fallback' | 'pre_parser';

/**
 * Audit telemetry recorded on a proposal for the StarBot Debug log and chat-export
 * diagnostics. Never shown in a chat bubble.
 */
export interface ProposalAudit {
  readonly selectedIntentId: string | null;
  readonly selectionPath: ProposalSelectionPath;
  readonly score: number | null;
  /** How the target was resolved: an exact name, a corrected prefix/typo, or a corrected verb typo. */
  readonly resolvedVia: 'exact' | 'prefix' | 'typo' | null;
}

/**
 * The single analysis of one clause, shared by the parser, the read-only gate and
 * proposal building, so a clause is normalized and entity-extracted exactly once.
 */
export interface ClauseAnalysis {
  /** The clause as typed, trimmed. */
  readonly clause: string;
  /** Whitespace tokens of the clause with their original case kept (for unresolved mentions). */
  readonly rawTokens: readonly string[];
  /** Lower-cased tokens with filler and articles removed, as the verb scan reads them. */
  readonly tokens: readonly string[];
  /** The normalized text the classifier reads. */
  readonly normalizedText: string;
  readonly extracted: EntityExtractionResult;
  /** The classifier's selected intent, or null when it selected none. */
  readonly selectedIntentId: string | null;
  readonly score: number | null;
}

/** One clause's mapping result, carried on a session step for the StarBot Debug log. */
export interface StarbotAuditEntry {
  /** The clause text exactly as the player typed it. */
  readonly inputText: string;
  readonly commandKind: string | null;
  /** The engine actions the clause's plan would dispatch (empty for reads and errors). */
  readonly engineActions: readonly GameAction[];
  /** Why the clause did not run, or null when it mapped cleanly. */
  readonly error: string | null;
  readonly readOnly: boolean;
  readonly selectedIntentId: string | null;
  readonly selectionPath: ProposalSelectionPath | null;
  readonly score: number | null;
  readonly resolvedVia: ProposalAudit['resolvedVia'];
}

/** A recognized command (or a recognized verb whose argument failed) awaiting confirmation. */
export interface ParsedCopilotProposal {
  /** The resolved command; null when the verb was found but its target could not be resolved. */
  readonly command: CopilotCommand | null;
  /** The clause of the input the command was found in. */
  readonly clause: string;
  /** Human-readable interpretation the player is asked to confirm. Empty when `command` is null. */
  readonly summary: string;
  /** Why the command cannot run right now (unknown target, wrong phase, not enough Energy…). */
  readonly rejection: string | null;
  /** Lightweight auto-correction note when a typo was matched to a known name, else null. */
  readonly note: string | null;
  /**
   * The command verb was read through a bounded typo correction ("landd" → "land"). A
   * mutating command carrying one must be confirmed, never run on the correction alone.
   */
  readonly verbCorrection?: { readonly typed: string; readonly corrected: string };
  /** Entities extracted from the clause, independent of where the verb sits. */
  readonly entities: readonly ExtractedEntity[];
  /** The choices of a name that matched several targets, each one re-running this clause. */
  readonly options: readonly ConversationOption[];

  /** A contract pick still outstanding ("which contract?"), answered by a bare reply. */
  readonly contractClarification?: ContractClarificationDraft;
  /** The one analysis of this clause, when the parser built it. */
  readonly clauseAnalysis?: ClauseAnalysis;
  /** Why this intent was selected, for the Debug log / export diagnostics only. */
  readonly audit?: ProposalAudit;
}

export type ConfirmationStatus =
  'none' | 'pending' | 'confirmed' | 'cancelled' | 'replaced' | 'blocked';

export interface CopilotMessage {
  readonly id: number;
  readonly role: 'user' | 'copilot';
  readonly text: string;
  readonly timestampMs: number;
  /** Game context when the message was written (transcript only). */
  readonly gamePhase: GamePhase;
  readonly locationId: string;
  /** How the Co-Pilot read a user message (transcript only). */
  readonly interpretation?: string;
  /** Lifecycle of the proposal a Co-Pilot message carries; `none` for everything else. */
  readonly confirmation: ConfirmationStatus;
  readonly card?: CopilotCard;
  /** Show a `[View on Map]` chip on this reply. */
  readonly viewOnMap?: boolean;
  /** Tappable phrases under this reply (the help drill-downs). */
  readonly quickPrompts?: readonly string[];
}

/**
 * The one proposal waiting for the player's yes / no. `maxCredits` is a spending limit the
 * player set in the same request; confirmation checks it against the live port again.
 */
export interface PendingProposal {
  readonly messageId: number;
  readonly command: CopilotCommand;
  readonly summary: string;
  readonly maxCredits?: number;
}

export interface CopilotSession {
  readonly messages: readonly CopilotMessage[];
  readonly pending: PendingProposal | null;
  /** What follow-up references may point at. The pending proposal is read from `pending`. */
  readonly context: ConversationContext;
  /** False once the player says "disable confirmation": no order asks "Proceed?". */
  readonly confirmations: boolean;
}

/**
 * The next session plus what the host must now do. `auditEntries` feed the StarBot Debug log.
 * Lives here (not in `copilotChatMessages`) so the audit helpers can use it without a cycle.
 */
export interface CopilotStep {
  readonly session: CopilotSession;
  readonly actions: readonly GameAction[];
  readonly effect: CopilotEffect | null;
  readonly auditEntries?: readonly StarbotAuditEntry[];
}

/** Entity kinds a follow-up can point at. Quantities, directions and probe tiers never are. */
export type ReferableType = 'system' | 'body' | 'element';

export interface ConversationEntity {
  readonly id: string;
  readonly type: ReferableType;
  readonly label: string;
}

/** One choice from a "matches several…" reply. `rewrite` is the clause re-run with this choice. */
export interface ConversationOption extends ConversationEntity {
  readonly rewrite: string;
}

export type LastTurn =
  { readonly kind: 'read'; readonly text: string } | { readonly kind: 'change' };

/** The last advice given, so asking for a hint again about the same thing goes one level deeper. */
export interface LastAdvice {
  readonly topic: string;
  readonly level: HintLevel;
  /** The validated phrase the advice suggested saying, for a follow-up "how". */
  readonly suggestedUtterance?: string;
  /** The hint text itself, so "how" can explain the recommendation it followed. */
  readonly text?: string;
}

export interface ConversationScope {
  readonly gamePhase: GamePhase;
  readonly locationId: string;
}

/** The contract listings last shown in chat, in display order, for index follow-ups. */
export interface ContractListMemory {
  readonly availableIds: readonly string[];
  readonly activeIds: readonly string[];
  /** Which list the player saw last ('available' board or 'active' hold). */
  readonly lastKind: 'available' | 'active';
  readonly scope: ConversationScope;
}

/** A contract question waiting for a numbered or named pick. */
export interface ContractClarification {
  readonly action: 'accept' | 'complete' | 'info';
  /** Candidate contract ids, in the order they were listed in the question. */
  readonly ids: readonly string[];
  readonly scope: ConversationScope;
}

export interface ConversationContext {
  readonly lastEntities: readonly ConversationEntity[];
  readonly lastCandidateList: readonly ConversationOption[];
  readonly lastTurn: LastTurn | null;
  readonly lastAdvice: LastAdvice | null;
  /** The most recent contract list shown, for "accept contract 1" index resolution. */
  readonly contractList: ContractListMemory | null;
  /** A pending contract clarification ("which contract?"), answered by a bare pick. */
  readonly contractClarification: ContractClarification | null;
  /** The game state that the two lists were recorded in. They are stale once it changes. */
  readonly scope: ConversationScope | null;
}

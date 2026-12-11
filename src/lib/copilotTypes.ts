/**
 * Shared types for the Ship Co-Pilot: the commands the deterministic parser can
 * recognize, the plan a command resolves to against the current game state, and
 * the reply shown in chat. Pure types — no runtime code.
 */
import type { GameAction, GamePhase, GameState } from '@/engine/gameStateMachine.types';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';

/** Nav-map route and telemetry commands. */
export type RouteCommand =
  | { readonly kind: 'save_route' | 'clear_route' | 'undo' }
  | { readonly kind: 'select' | 'deselect' | 'info'; readonly systemId: string };

/** Read-only reports plus the transcript export and local-inspection commands. */
export type InfoCommand =
  | {
      readonly kind:
        | 'status'
        | 'where'
        | 'cargo'
        | 'probes'
        | 'energy'
        | 'codex'
        | 'goals'
        | 'help'
        | 'export'
        | 'export_file'
        | 'local_bodies'
        | 'minables_here';
    }
  | { readonly kind: 'body_info'; readonly bodyId: string };

/** Phase-aware gameplay commands. */
export type FlightCommand =
  | {
      readonly kind:
        | 'warp'
        | 'abort'
        | 'scan'
        | 'land'
        | 'takeoff'
        | 'port'
        | 'market'
        | 'start'
        | 'undock'
        | 'back'
        | 'continue'
        | 'roll';
    }
  | { readonly kind: 'orbit'; readonly bodyId: string }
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
export type HowToTopic = 'scan' | 'mine' | 'warp' | 'trade' | 'route' | 'next';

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

/** A fully resolved command: every target is already an id/symbol in scope. */
export type CopilotCommand = RouteCommand | InfoCommand | FlightCommand | OnboardingCommand;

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
}

export interface ConversationScope {
  readonly gamePhase: GamePhase;
  readonly locationId: string;
}

export interface ConversationContext {
  readonly lastEntities: readonly ConversationEntity[];
  readonly lastCandidateList: readonly ConversationOption[];
  readonly lastTurn: LastTurn | null;
  readonly lastAdvice: LastAdvice | null;
  /** The game state that the two lists were recorded in. They are stale once it changes. */
  readonly scope: ConversationScope | null;
}

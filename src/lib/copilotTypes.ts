/**
 * Shared types for the Ship Co-Pilot: the commands the deterministic parser can
 * recognize, the plan a command resolves to against the current game state, and
 * the reply shown in chat. Pure types — no runtime code.
 */
import type { GameAction } from '@/engine/gameStateMachine.types';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';

/** Nav-map route and telemetry commands. */
export type RouteCommand =
  | { readonly kind: 'save_route' | 'clear_route' | 'undo' }
  | { readonly kind: 'select' | 'deselect' | 'info'; readonly systemId: string };

/** Read-only reports plus the transcript export commands. */
export interface InfoCommand {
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
    | 'export_file';
}

/** Phase-aware gameplay commands. */
export type FlightCommand =
  | { readonly kind: 'warp' | 'abort' | 'scan' | 'land' | 'takeoff' | 'port' | 'market' }
  | { readonly kind: 'orbit'; readonly bodyId: string }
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
  | { readonly kind: 'howto'; readonly topic: HowToTopic };

/** StarBot speaks the given words as its reply. Chat only: it never reaches the engine. */
export interface SayCommand {
  readonly kind: 'say';
  /** The words to speak, already cleaned of the verb, lead-ins and recipient. Empty when none were given. */
  readonly text: string;
}

/** Commands that get their reply at once, with no confirmation: onboarding questions and `say`. */
export type ImmediateCommand = OnboardingCommand | SayCommand;

/** A fully resolved command: every target is already an id/symbol in scope. */
export type CopilotCommand =
  RouteCommand | InfoCommand | FlightCommand | OnboardingCommand | SayCommand;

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

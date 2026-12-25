/**
 * Contract intents for the Ship Co-Pilot catalog: board lists and searches are
 * read-only, accept/turn-in mutate through confirmation, and the two
 * "can I…?" checks only report eligibility. Spliced into `INTENTS` by
 * `copilotIntentCatalog`; this module is data only. The catalog's shared
 * intent types also live here, so the catalog can splice these in one-way.
 */
import type { CopilotCommand, EntityType } from './copilotTypes';
import type { GamePhase } from '@/engine/gameStateMachine.types';
export type SemanticIntentId =
  | 'navigate_to'
  | 'deselect_route'
  | 'inspect_location'
  | 'check_status'
  | 'check_location'
  | 'check_cargo'
  | 'check_energy'
  | 'check_probes'
  | 'check_codex'
  | 'check_objectives'
  | 'check_help'
  | 'export_transcript'
  | 'download_transcript'
  | 'scan_current_area'
  | 'scan_frontier'
  | 'leave_here'
  | 'list_credits_log'
  | 'list_energy_log'
  | 'orbit_body'
  | 'land_on_body'
  | 'take_off'
  | 'mine_element'
  | 'enter_spaceport'
  | 'enter_market'
  | 'buy_resource'
  | 'sell_resource'
  | 'buy_probes'
  | 'launch_probe'
  | 'engage_warp'
  | 'abort_current_action'
  | 'route_undo'
  | 'route_clear'
  | 'route_save'
  | 'list_contracts'
  | 'list_active_contracts'
  | 'inspect_contract'
  | 'accept_contract'
  | 'complete_contract'
  | 'check_contract_accept'
  | 'check_contract_complete'
  | 'advance_time'
  | 'back_to_system'
  | 'check_minables_here'
  | 'continue_after_pirate_loss'
  | 'inspect_body'
  | 'element_price'
  | 'inspect_planets'
  | 'inspect_lanes'
  | 'inspect_base'
  | 'inspect_contracts'
  | 'inspect_market'
  | 'probe_status_one'
  | 'probe_findings'
  | 'probe_route'
  | 'probe_range'
  | 'probe_catalog'
  | 'probe_fault'
  | 'list_local_bodies'
  | 'clear_chat'
  | 'check_time'
  | 'check_date'
  | 'check_credits'
  | 'list_expenses'
  | 'list_income'
  | 'check_finances'
  | 'chart_nearby'
  | 'colony_status'
  | 'establish_colony'
  | 'finish_colony'
  | 'breach_freighter'
  | 'read_bot_script'
  | 'save_bot_script_note'
  | 'disable_bot_script'
  | 'swap_bot_settlement'
  | 'skim_bot_settlement'
  | 'list_hacked_bots'
  | 'read_bot_status'
  | 'read_bot_fault'
  | 'read_bot_earnings'
  | 'pause_hacked_bots'
  | 'resume_hacked_bots'
  | 'debug_help'
  | 'debug_list_freighters'
  | 'debug_list_colonies'
  | 'debug_find_element'
  | 'debug_move_player'
  | 'remove_colony'
  | 'list_systems'
  | 'list_route'
  | 'open_nav'
  | 'list_next_hops'
  | 'list_lanes'
  | 'new_course'
  | 'list_moons'
  | 'list_menu'
  | 'minigame_assist'
  | 'acknowledge_result'
  | 'start_run'
  | 'undock_spaceport'
  | 'check_exits'
  | 'continue_endless'
  | 'new_run'
  | 'play_cargo_snag'
  | 'route_load'
  | 'pybot_status'
  | 'pybot_dump'
  | 'pybot_activate'
  | 'pybot_launch_charter'
  | 'pybot_orders'
  | 'pybot_pause'
  | 'pybot_resume'
  | 'pybot_deactivate'
  | 'pybot_test'
  | 'pybot_reset_memory'
  | 'pybot_list_scripts'
  | 'pybot_log'
  | 'pybot_help'
  | 'pybot_open'
  | 'list_loans'
  | 'list_colonies'
  | 'open_bank'
  | 'leave_bank'
  | 'take_loan'
  | 'payoff_loan';

export interface IntentDefinition {
  /** Stable intent id, separate from any raw command verb. */
  readonly id: SemanticIntentId;
  /** Natural-language examples players may say. `{slot}` marks an entity. */
  readonly examples: readonly string[];
  /** Verbs and short phrases that point at this intent. */
  readonly aliases: readonly string[];
  /** Slots an utterance of this intent should provide. */
  readonly requiredSlots?: readonly string[];
  /** Slots the planner fills from defaults or current state. */
  readonly optionalSlots?: readonly string[];
  /** True when the intent can never propose an engine mutation. */
  readonly readOnly: boolean;
  /** The existing canonical command kind this intent maps to. */
  readonly commandKind: CopilotCommand['kind'];
  /** Phases where this intent is plausible; a ranking signal only. */
  readonly phaseHints?: readonly GamePhase[];
  /**
   * True when only the whole-line table in `copilotExactCommands`, or a pre-parser that claims its
   * own unique word (`copilotPybotParser`), can reach this intent. The classifier never ranks it,
   * so its words cannot change how any other sentence is read.
   */
  readonly exactOnly?: boolean;
}

/** Slot name → the entity type that can satisfy it. Every catalog slot must appear here. */
export const SLOT_ENTITY_TYPE: ReadonlyMap<string, EntityType> = new Map([
  ['destination', 'system'],
  ['location', 'system'],
  ['body', 'body'],
  ['element', 'element'],
  ['quantity', 'quantity'],
  ['seconds', 'quantity'],
  ['minutes', 'quantity'],
  ['direction', 'direction'],
  ['tier', 'probe_tier'],
  ['probe', 'probe_tier'],
]);

export const CONTRACT_INTENTS: readonly IntentDefinition[] = [
  {
    id: 'list_contracts',
    examples: [
      'list contracts',
      'find contracts to {destination}',
      'sort contracts by payout',
      'search contracts for {element}',
    ],
    aliases: [
      'list contracts',
      'job board',
      'search contracts',
      'find contracts',
      'sort contracts',
    ],
    optionalSlots: ['destination', 'element'],
    readOnly: true,
    commandKind: 'contracts_available',
    phaseHints: ['SPACEPORT_WELCOME', 'SPACEPORT_JOB_BOARD'],
  },
  {
    id: 'list_active_contracts',
    examples: ['show my contracts', 'what contracts do i have'],
    aliases: ['my contracts', 'active contracts'],
    readOnly: true,
    commandKind: 'contracts_active',
  },
  {
    id: 'inspect_contract',
    examples: ['tell me about contract {quantity}', 'inspect contract 1'],
    aliases: ['inspect contract', 'contract details'],
    optionalSlots: ['quantity'],
    readOnly: true,
    commandKind: 'contract_info',
  },
  {
    id: 'accept_contract',
    examples: ['accept contract 1', 'buy contract 2', 'take the contract to {destination}'],
    aliases: ['accept contract', 'buy contract', 'take contract'],
    optionalSlots: ['destination'],
    readOnly: false,
    commandKind: 'contract_accept',
    phaseHints: ['SPACEPORT_WELCOME', 'SPACEPORT_JOB_BOARD'],
  },
  {
    id: 'complete_contract',
    examples: ['complete contract 1', 'complete delivery'],
    aliases: ['complete contract', 'turn in contract', 'deliver contract'],
    readOnly: false,
    commandKind: 'contract_complete',
    phaseHints: ['SPACEPORT_WELCOME', 'SPACEPORT_JOB_BOARD', 'STAR_SYSTEM_HUB'],
  },
  {
    id: 'check_contract_accept',
    examples: ['can i accept contract 1', 'can i afford this contract'],
    aliases: ['can i accept'],
    readOnly: true,
    commandKind: 'contract_accept_check',
  },
  {
    id: 'check_contract_complete',
    examples: ['can i complete my contract here', 'can i turn in this contract'],
    aliases: ['can i complete'],
    readOnly: true,
    commandKind: 'contract_complete_check',
  },
];

/** Bank loan intents: the read is a whole-line command; take/payoff carry a 1-based index. */
export const LOAN_INTENTS: readonly IntentDefinition[] = [
  {
    id: 'take_loan',
    examples: ['take loan {quantity}', 'take the loan {quantity}'],
    aliases: ['take loan', 'borrow loan'],
    optionalSlots: ['quantity'],
    readOnly: false,
    commandKind: 'loan_take',
    phaseHints: ['SPACEPORT_WELCOME', 'SPACEPORT_BANK'],
  },
  {
    id: 'payoff_loan',
    examples: ['payoff loan {quantity}', 'repay loan {quantity}', 'pay off loan {quantity}'],
    aliases: ['payoff loan', 'repay loan', 'pay off loan'],
    optionalSlots: ['quantity'],
    readOnly: false,
    commandKind: 'loan_payoff',
  },
];

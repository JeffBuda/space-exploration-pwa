/**
 * Catalog shape tests for `copilotIntentCatalog`. The catalog is declarative
 * data only: these tests prove its ids, kinds, slots and classifications are
 * self-consistent. Parser behavior itself is untouched by this file.
 */
import { describe, it, expect } from 'vitest';
import type { CopilotCommand } from './copilotTypes';
import { EXACT_COMMANDS } from './copilotExactCommands';
import { VERB_PHRASES } from './copilotVocabulary';
import {
  INTENTS,
  intentOfId,
  intentsForCommand,
  readOnlyIntents,
  mutatingIntents,
  catalogCommandKinds,
  exampleSlots,
  validateIntentSlots,
  type IntentDefinition,
  type SemanticIntentId,
} from './copilotIntentCatalog';
import { SLOT_ENTITY_TYPE } from './copilotIntentCatalogContracts';

/** Every command kind the parser can produce: verb-phrase kinds plus `buy_probe`, which the
 * trade resolver constructs for "buy N <tier> probes" rather than listing as a verb. */
const KNOWN_KINDS: Set<CopilotCommand['kind']> = new Set<CopilotCommand['kind']>([
  ...VERB_PHRASES.map(([, kind]) => kind),
  // `buy_probe` is constructed by the trade resolver for probe purchases; no verb lists it.
  'buy_probe',
  // `body_info` is constructed by the `info` resolver when the argument names a body.
  'body_info',
  // Contract kinds are constructed by the contract detector, not the verb catalog.
  // Bank loan kinds are constructed by the loan detector the same way (`loans` rides the exact table).
  'contracts_available',
  'contracts_active',
  'contract_info',
  'contract_accept',
  'contract_complete',
  'contract_accept_check',
  'contract_complete_check',
  'loan_take',
  'loan_payoff',
  // `inspect` comes from the inspection questions, which no verb lists.
  'inspect',
  // `element_price` comes from the price questions, which no verb lists.
  'element_price',
  // `probe_detail` comes from the probe questions, which no verb lists.
  'probe_detail',
  // `scan_frontier` is built by the scan resolver when the args name the frontier.
  'scan_frontier',
  // AutoPylot (`pybot`) kinds are built by `copilotPybotParser`, which claims "autopylot" / "pybot".
  'pybot_status',
  'pybot_dump',
  'pybot_activate',
  'pybot_launch_charter',
  'pybot_orders',
  'pybot_pause',
  'pybot_resume',
  'pybot_deactivate',
  'pybot_test',
  'pybot_reset_memory',
  'pybot_list_scripts',
  'pybot_log',
  'pybot_help',
  'pybot_open',
  // Tester kinds are built by `copilotDebugParser`, which claims a line that opens with "debug".
  'debug_help',
  'debug_freighters',
  'debug_colonies',
  'debug_find_element',
  'debug_move',
  // The whole-line commands (`time`, `route`, `clear`…) are matched by their own table, not a verb.
  ...EXACT_COMMANDS.map((entry) => entry.command.kind),
]);

const READ_ONLY_IDS = [
  'debug_help',
  'debug_list_freighters',
  'debug_list_colonies',
  'debug_find_element',
  'read_bot_script',
  'list_hacked_bots',
  'read_bot_status',
  'read_bot_fault',
  'read_bot_earnings',
  'check_status',
  'check_location',
  'check_cargo',
  'check_energy',
  'check_probes',
  'check_codex',
  'check_objectives',
  'check_help',
  'inspect_location',
  'inspect_planets',
  'inspect_lanes',
  'inspect_base',
  'inspect_contracts',
  'inspect_market',
  'probe_status_one',
  'probe_findings',
  'probe_route',
  'probe_range',
  'probe_catalog',
  'probe_fault',
  'export_transcript',
  'download_transcript',
  'list_local_bodies',
  'inspect_body',
  'check_minables_here',
  'check_time',
  'check_date',
  'check_credits',
  'list_credits_log',
  'list_energy_log',
  'list_expenses',
  'list_income',
  'list_colonies',
  'colony_status',
  'check_finances',
  'chart_nearby',
  'list_systems',
  'list_route',
  'list_next_hops',
  'list_lanes',
  'open_nav',
  'list_moons',
  'list_menu',
  'element_price',
  'check_exits',
  'pybot_status',
  'pybot_dump',
  'pybot_test',
  'pybot_list_scripts',
  'pybot_log',
  'pybot_help',
  'pybot_open',
] as const;

const MUTATING_IDS = [
  'debug_move_player',
  'new_course',
  'navigate_to',
  'deselect_route',
  'route_undo',
  'route_clear',
  'route_save',
  'engage_warp',
  'establish_colony',
  'abort_current_action',
  'scan_current_area',
  'scan_frontier',
  'leave_here',
  'orbit_body',
  'land_on_body',
  'take_off',
  'mine_element',
  'enter_spaceport',
  'enter_market',
  'finish_colony',
  'breach_freighter',
  'save_bot_script_note',
  'disable_bot_script',
  'swap_bot_settlement',
  'skim_bot_settlement',
  'pause_hacked_bots',
  'resume_hacked_bots',
  'remove_colony',
  'buy_resource',
  'sell_resource',
  'buy_probes',
  'launch_probe',
  'clear_chat',
  'acknowledge_result',
  'continue_endless',
  'new_run',
  'play_cargo_snag',
  'route_load',
  'pybot_activate',
  'pybot_launch_charter',
  'pybot_orders',
  'pybot_pause',
  'pybot_resume',
  'pybot_deactivate',
  'pybot_reset_memory',
] as const;

/** Look up an intent, failing the test if the catalog is missing it. */
function requiredIntent(id: SemanticIntentId): IntentDefinition {
  const intent = intentOfId(id);
  if (!intent) throw new Error(`catalog is missing intent "${id}"`);
  return intent;
}

describe('catalog shape', () => {
  it('declares unique ids', () => {
    const ids = INTENTS.map((intent) => intent.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every intent at least one non-empty example', () => {
    for (const intent of INTENTS) {
      expect(intent.examples.length).toBeGreaterThan(0);
      for (const example of intent.examples) {
        expect(example.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('maps every intent to a known parser command kind', () => {
    for (const intent of INTENTS) {
      expect(KNOWN_KINDS.has(intent.commandKind)).toBe(true);
    }
  });

  it('represents every existing canonical command kind', () => {
    const covered = new Set(INTENTS.map((intent) => intent.commandKind));
    for (const kind of KNOWN_KINDS) {
      expect(covered.has(kind)).toBe(true);
    }
  });

  it('declares exactly the slots that appear as placeholders in examples', () => {
    const problems: string[] = [];
    for (const intent of INTENTS) {
      const declared = new Set([...(intent.requiredSlots ?? []), ...(intent.optionalSlots ?? [])]);
      for (const example of intent.examples) {
        for (const slot of exampleSlots(example)) {
          if (!declared.has(slot)) {
            problems.push(`${intent.id} uses {${slot}} in "${example}" but does not declare it`);
          }
        }
      }
      for (const slot of declared) {
        if (!intent.examples.some((example) => exampleSlots(example).includes(slot))) {
          problems.push(`${intent.id} declares slot "${slot}" but no example uses it`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('maps every required slot to an entity type, and fails loudly otherwise', () => {
    for (const intent of INTENTS) {
      for (const slot of intent.requiredSlots ?? []) {
        expect(SLOT_ENTITY_TYPE.has(slot), `${intent.id} slot "${slot}"`).toBe(true);
      }
    }
    expect(() => validateIntentSlots(INTENTS)).not.toThrow();
    const bogus: IntentDefinition = {
      ...requiredIntent('check_status'),
      requiredSlots: ['bogus_slot'],
    };
    expect(() => validateIntentSlots([bogus])).toThrow(/bogus_slot/);
  });

  it('declares at least one slot for every parameterized intent', () => {
    for (const intent of INTENTS) {
      const parameterized = intent.examples.some((example) => exampleSlots(example).length > 0);
      if (parameterized) {
        const declared = [...(intent.requiredSlots ?? []), ...(intent.optionalSlots ?? [])];
        expect(declared.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('read-only versus mutating classification', () => {
  it('classifies read queries as read-only', () => {
    for (const id of READ_ONLY_IDS) {
      const intent = intentOfId(id);
      expect(intent).toBeDefined();
      expect(intent?.readOnly).toBe(true);
    }
  });

  it('classifies state-changing commands as mutating', () => {
    for (const id of MUTATING_IDS) {
      const intent = intentOfId(id);
      expect(intent).toBeDefined();
      expect(intent?.readOnly).toBe(false);
    }
  });

  it('partitions every intent into exactly one of the two lists', () => {
    const readOnly = readOnlyIntents();
    const mutating = mutatingIntents();
    expect(readOnly.length + mutating.length).toBe(INTENTS.length);
    const readOnlyIds = new Set(readOnly.map((intent) => intent.id));
    for (const intent of mutating) {
      expect(readOnlyIds.has(intent.id)).toBe(false);
    }
  });
});

describe('ambiguous wording is not forced into one intent', () => {
  it('keeps inspect_location and navigate_to as separate intents with different kinds', () => {
    const inspect = intentOfId('inspect_location');
    const navigate = intentOfId('navigate_to');
    expect(inspect).toBeDefined();
    expect(navigate).toBeDefined();
    expect(inspect?.id).not.toBe(navigate?.id);
    expect(inspect?.commandKind).toBe('info');
    expect(navigate?.commandKind).toBe('select');
  });

  it('offers "check out" as inspect wording without collapsing navigation into it', () => {
    const inspect = requiredIntent('inspect_location');
    const navigate = requiredIntent('navigate_to');
    expect(inspect.aliases).toContain('check out');
    expect(navigate.examples).toContain('can we head over to {destination}');
    expect(inspect.examples).not.toContain('can we head over to {destination}');
  });
});

describe('lookups', () => {
  it('finds an intent by id', () => {
    expect(intentOfId('mine_element')?.commandKind).toBe('mine');
    expect(intentOfId('buy_probes')?.commandKind).toBe('buy_probe');
    expect(intentOfId('mine_element')?.requiredSlots).toEqual(['element']);
  });

  it('groups intents by command kind', () => {
    expect(intentsForCommand('select').map((intent) => intent.id)).toEqual(['navigate_to']);
    expect(intentsForCommand('buy').map((intent) => intent.id)).toEqual(['buy_resource']);
    expect(intentsForCommand('bogus' as CopilotCommand['kind'])).toEqual([]);
  });

  it('lists every covered command kind exactly once', () => {
    const kinds = catalogCommandKinds();
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds).toContain('export_file');
  });

  it('returns undefined for an unknown id; an alias is not an id', () => {
    expect(intentOfId('no_such_intent')).toBeUndefined();
    expect(intentOfId('scan')).toBeUndefined();
  });
});

describe('example slots', () => {
  it('extracts placeholders in order', () => {
    expect(exampleSlots('buy {quantity} {element}')).toEqual(['quantity', 'element']);
    expect(exampleSlots('status')).toEqual([]);
    expect(exampleSlots('launch {tier} probe {direction}')).toEqual(['tier', 'direction']);
  });
});

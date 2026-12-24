/**
 * Whole-line hacked-bot commands for the Ship Co-Pilot: the d100 breach of a freighter at the ship's
 * node, reads of the bots the player hacked, and orders on them. An order changes a bot or the notes,
 * so it is never read-only; reading a script, a status, a fault or earnings is.
 */
import type { SemanticIntentId } from './copilotIntentCatalogContracts';
import type { CopilotCommand } from './copilotTypes';

export const HACK_EXACT_COMMANDS: readonly {
  readonly inputs: readonly string[];
  readonly id: SemanticIntentId;
  readonly command: CopilotCommand;
  readonly readOnly: boolean;
}[] = [
  {
    id: 'breach_freighter',
    command: { kind: 'hack_breach' },
    readOnly: false,
    inputs: ['hack bot', 'breach transponder'],
  },
  {
    id: 'read_bot_script',
    command: { kind: 'hack_script' },
    readOnly: true,
    inputs: ['show bot script', 'list bot script', 'read bot script'],
  },
  {
    id: 'save_bot_script_note',
    command: { kind: 'hack_copy_script' },
    readOnly: false,
    inputs: ['save bot script to note', 'copy bot script to note'],
  },
  {
    id: 'disable_bot_script',
    command: { kind: 'hack_disable' },
    readOnly: false,
    inputs: ['clear bot script', 'disable bot'],
  },
  {
    id: 'swap_bot_settlement',
    command: { kind: 'hack_swap_account' },
    readOnly: false,
    inputs: ['replace settlement account', 'use my account for settlement'],
  },
  {
    id: 'skim_bot_settlement',
    command: { kind: 'hack_skim' },
    readOnly: false,
    inputs: ['skim bot profit', 'use skim settlement'],
  },
  {
    id: 'list_hacked_bots',
    command: { kind: 'hack_list' },
    readOnly: true,
    inputs: ['list hacked bots', 'show hacked bots'],
  },
  {
    id: 'read_bot_status',
    command: { kind: 'hack_status' },
    readOnly: true,
    inputs: ['bot status', 'show bot status'],
  },
  {
    id: 'read_bot_fault',
    command: { kind: 'hack_fault' },
    readOnly: true,
    inputs: ['bot fault', 'show bot faults'],
  },
  {
    id: 'read_bot_earnings',
    command: { kind: 'hack_earnings' },
    readOnly: true,
    inputs: ['bot earnings', 'show bot earnings'],
  },
  {
    id: 'pause_hacked_bots',
    command: { kind: 'hack_pause' },
    readOnly: false,
    inputs: ['pause bots', 'pause hacked bots'],
  },
  {
    id: 'resume_hacked_bots',
    command: { kind: 'hack_resume' },
    readOnly: false,
    inputs: ['resume bots', 'resume hacked bots'],
  },
];

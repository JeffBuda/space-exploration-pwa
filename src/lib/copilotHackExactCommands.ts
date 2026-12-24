/**
 * Whole-line hacked-bot commands for the Ship Co-Pilot: the d100 breach of a freighter at the ship's
 * node, and the orders on the freighter it hacked. Every order changes the bot or the notes, so only
 * reading the script is read-only.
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
    inputs: ['hack bot', 'hack npc', 'breach transponder'],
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
];

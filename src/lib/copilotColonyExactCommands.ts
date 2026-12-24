/**
 * Whole-line colony commands for the Ship Co-Pilot: the read-only colony reports and the establish,
 * finish and remove orders for the body the ship orbits. The orders change the game, so a question or a
 * negation never reaches them.
 */
import type { SemanticIntentId } from './copilotIntentCatalogContracts';
import type { CopilotCommand } from './copilotTypes';

export const COLONY_EXACT_COMMANDS: readonly {
  readonly inputs: readonly string[];
  readonly id: SemanticIntentId;
  readonly command: CopilotCommand;
  readonly readOnly: boolean;
}[] = [
  {
    id: 'list_colonies',
    command: { kind: 'colonies' },
    readOnly: true,
    inputs: ['colonies', 'list colonies', 'ls colonies', 'colony list', 'colonies list'],
  },
  {
    id: 'colony_status',
    command: { kind: 'colony_status' },
    readOnly: true,
    inputs: ['colony status', 'colony', 'can i build a colony here?'],
  },
  {
    id: 'establish_colony',
    command: { kind: 'colony_establish' },
    readOnly: false,
    inputs: ['establish colony', 'build colony', 'start colony'],
  },
  {
    id: 'finish_colony',
    command: { kind: 'colony_finish' },
    readOnly: false,
    inputs: ['finish colony', 'complete colony'],
  },
  {
    id: 'remove_colony',
    command: { kind: 'colony_remove' },
    readOnly: false,
    inputs: ['remove colony', 'abandon colony', 'cancel colony'],
  },
];

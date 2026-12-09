/** Renders `docs/starbot/COMMANDS.md` from the intent ledger (GRD-037). */

import { ledgerIntents, ledgerKeysWithStatus } from './ledgerView';
import { META_INTENTS } from './metaIntents';

const MIN_COLUMN_WIDTH = 3;

function table(header: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const widths = header.map((title, column) =>
    Math.max(MIN_COLUMN_WIDTH, title.length, ...rows.map((row) => (row[column] ?? '').length))
  );
  const line = (cells: readonly string[]): string =>
    `| ${cells.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join(' | ')} |`;
  const separator = `| ${widths.map((width) => '-'.repeat(width)).join(' | ')} |`;
  return [line(header), separator, ...rows.map(line)];
}

function actionTable(keys: readonly string[]): string[] {
  if (keys.length === 0) return ['None.'];
  return table(
    ['Action'],
    keys.map((key) => [`\`${key}\``])
  );
}

export function renderCommandsDoc(): string {
  const intents = ledgerIntents();
  const missing = ledgerKeysWithStatus('missing');
  const internal = ledgerKeysWithStatus('internal');
  const intentRows = intents.map(({ key, intent }) => [
    `\`${key}\``,
    intent.name,
    intent.risk,
    intent.examples.map((example) => `\`${example}\``).join('; '),
  ]);
  return [
    '# StarBot Commands',
    '',
    'Generated from `src/playkit/ledger.ts`. Do not edit by hand. After you change the ledger, run `UPDATE_DOCS=1 npx vitest run src/playkit/commandsDoc.test.ts` and then `npx prettier --write docs/starbot/COMMANDS.md`.',
    '',
    `## Intents (${intents.length})`,
    '',
    ...table(['Action', 'Intent', 'Risk', 'Example phrases'], intentRows),
    '',
    `## Reserved commands (${META_INTENTS.length})`,
    '',
    'Always available. They win over any game verb (D-025).',
    '',
    ...table(
      ['Command', 'Example phrases'],
      META_INTENTS.map(({ name, examples }) => [
        `\`${name}\``,
        examples.map((example) => `\`${example}\``).join('; '),
      ])
    ),
    '',
    `## Missing intents (${missing.length})`,
    '',
    'Player actions that have no intent yet. W6 must clear this list.',
    '',
    ...actionTable(missing),
    '',
    `## Internal actions (${internal.length})`,
    '',
    'Actions that are never a player command.',
    '',
    ...actionTable(internal),
    '',
  ].join('\n');
}

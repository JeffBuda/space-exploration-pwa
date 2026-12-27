/** What `debug help` says. The noun list is built from the sources, so it can never fall behind them. */
import { sourceOf } from './sources';
import type { NounId } from './types';
import { NOUN_WORDS, PAGE_SIZE } from './vocabulary';

const NOUNS: readonly NounId[] = [
  'systems',
  'lanes',
  'bodies',
  'elements',
  'ports',
  'colonies',
  'contracts',
  'probes',
  'freighters',
  'fleet',
  'pirates',
  'notes',
  'loans',
  'ledger',
  'goals',
];

/** Words the shell understands but never prints back to the player. */
const INPUT_ONLY_WORDS: ReadonlySet<string> = new Set(['npc', 'npcs']);

const OVERVIEW = [
  'Debug shell. It sees the whole sector, fog of war or not. Start a line with "debug" or "dbg".',
  '- Look: debug ls <thing> [filters]. Things: systems, lanes, bodies, elements, ports, colonies, contracts, probes, freighters, fleet, pirates, notes, loans, ledger, goals.',
  '- Find: debug find iron · debug cat colony earth · debug count colonies.',
  '- Shape: add head 5, tail 3, sort pay desc, grep gold, fields a b, count. Join with |, then, or >.',
  `- Page: ${String(PAGE_SIZE)} rows at a time. Say more, prev, or page 2.`,
  '- Export: ... then note [title] saves the whole result as a note. ... then copy puts it on the clipboard.',
  '- Travel: ... then move [N | dest] goes to the first (or Nth) row, then dock enters its port. debug move <place> goes to a named place.',
  '- Make: debug new colony <body> [5%] · new freighter [at <port>] [to <port>] [hacked] · new probe [N] [mk2] [at <system> NE] · new pirate [on <lane>].',
  '- Remove: debug rm colony <body> · rm freighter <id> · ... then rm. It always asks first.',
  '- Set: debug set credits 5000 · set energy max · set bankruptcy -250. Skip time: debug skip 10m (up to 7 days).',
  '- More: debug help nouns · filters · stages · examples.',
].join('\n');

const FILTERS = [
  'Filters go after the thing:',
  '- Place: in sol · at kepler · within 3 hops of sol · from sol · to tesla',
  '- Element: with iron · with Au',
  '- State words: scanned, unscanned, revealed, hidden, visited, pirated, hacked, docked, flying, active, building, listed, unlocked',
  '- Compare: where pay>500 · pay>=500 and hops<4 · safety=unsafe · name~kepler',
  '- Text: named kep · grep gold',
].join('\n');

const STAGES = [
  'Stages (join with |, then, or >):',
  '- head N / top N / first N · tail N / last N · sort <field> [desc] · reverse · count',
  '- fields a b (choose columns; "fields all" shows all) · grep <text> · where <field><op><value>',
  '- page N · more · prev · cat (every field of each row)',
  '- note [title] · copy · move [N | dest] · dock · rm (asks first)',
].join('\n');

const EXAMPLES = [
  'Examples:',
  '- debug ls pirated lanes then sort ly desc then head 5 then note pirates',
  '- debug find unscanned bodies with gold | copy',
  '- debug ls contracts sort pay desc top 1 then move then dock',
  '- debug ls freighters hacked',
  '- debug cat colony earth',
  '- debug ls systems within 2 hops of sol',
  '- debug new colony earth 5% · debug new probe 3 mk2 · debug ls colonies then rm · debug skip 1h30m',
].join('\n');

function nounsText(): string {
  const lines = NOUNS.map((noun) => {
    const aliases = Object.entries(NOUN_WORDS)
      .filter(([word, id]) => id === noun && word !== noun && !INPUT_ONLY_WORDS.has(word))
      .map(([word]) => word);
    const extra = aliases.length === 0 ? '' : ` (also ${aliases.join(', ')})`;
    return `- ${noun}${extra}: ${sourceOf(noun).columns.join(' ')}`;
  });
  return ['Things you can list, and the fields each row shows:', ...lines].join('\n');
}

export function helpText(topic: string): string {
  if (topic.startsWith('noun') || topic.startsWith('thing')) return nounsText();
  if (topic.startsWith('filter')) return FILTERS;
  if (topic.startsWith('stage') || topic.startsWith('pipe')) return STAGES;
  if (topic.startsWith('example')) return EXAMPLES;
  return OVERVIEW;
}

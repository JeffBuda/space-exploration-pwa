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
  '- Map: debug path <a> [to <b>] · neighbors [<system>] · map [<system>] [within N hops] · check · reveal [<system> | all] [scanned].',
  '- Playtest: debug state [path] · diff · log [voice|ui|actions] · audit · seed · device · report · snapshot [save|load|rm <name>] · new run seed <seed>.',
  '- More: debug help nouns · filters · stages · map · playtest · examples.',
].join('\n');

const FILTERS = [
  'Filters go after the thing:',
  '- Place: in sol · at kepler · within 3 hops of sol · from sol · to tesla',
  '- Element: with iron · with Au',
  '- State words: scanned, unscanned, revealed, hidden, visited, pirated, hacked, docked, flying, active, building, listed, unlocked',
  '- Compare: where pay>500 · pay>=500 and hops<4 · port=yes · name~kepler',
  '- Text: named kep · grep gold',
].join('\n');

const STAGES = [
  'Stages (join with |, then, or >):',
  '- head N / top N / first N · tail N / last N · sort <field> [desc] · reverse · count',
  '- fields a b (choose columns; "fields all" shows all) · grep <text> · where <field><op><value>',
  '- page N · more · prev · cat (every field of each row)',
  '- note [title] · copy · move [N | dest] · dock · rm (asks first)',
].join('\n');

const MAP_TOOLS = [
  'Map tools (they see every system, revealed or not):',
  '- debug path sol to tesla: the cheapest chain of lanes, one row per lane, with ly, energy and time. One place means "from here".',
  '- debug neighbors [<system>]: the systems one lane away, nearest first.',
  '- debug map [<system>] [within N hops]: an outline of the sector around a system, 2 hops by default, at most 8.',
  '- debug check: runs every integrity check on the lanes, discovery, colonies, freighters and probes. Add "then where result=FAIL then cat" for every problem.',
  '- debug reveal [<system> | all] [scanned]: show a system on the map, or scan it (which also shows its neighbours). Needs the exact name.',
].join('\n');

const PLAYTEST_TOOLS = [
  'Playtest tools:',
  '- debug state [path]: peek at any field of the live state, for example "debug state credits" or "debug state colonies[0]".',
  '- debug diff: what the last chat command changed, field by field.',
  '- debug log [voice | ui | starbot | actions] · debug audit: the Debug log, the StarBot audit lines and the engine action log. Newest page first; "prev" goes back.',
  '- debug snapshot [save | load | rm <name>]: five slots that hold a whole run. load and rm always ask first.',
  '- debug seed shows the seed. debug new run seed <seed> starts a run from it, after asking.',
  '- debug device: viewport, safe area, keyboard and install state. debug report: a paste-ready bug report; add "then copy".',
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
  '- debug path sol to tesla then move 2 · debug map sol within 3 hops then copy · debug check',
  '- debug snapshot save before-spawn · debug new freighter · debug diff · debug snapshot load before-spawn',
  '- debug report then copy · debug device · debug log actions then tail 10',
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
  if (topic.startsWith('map') || topic.startsWith('tool')) return MAP_TOOLS;
  if (topic.startsWith('play') || topic.startsWith('phone')) return PLAYTEST_TOOLS;
  return OVERVIEW;
}

import type {
  ReferenceEntry,
  ReferenceGroup,
  ReferencePolicy,
  UnsupportedPhrase,
} from './referenceTypes';

const GROUP_ORDER: readonly ReferenceGroup[] = [
  'Ship and chat',
  'Lists',
  'Map and route',
  'Flight',
  'Surface and mining',
  'Port and trading',
  'Probes',
  'AutoBot',
  'Contracts',
  'Inspection',
  'Questions and advice',
  'Conversation',
];

const CONFIRMS: Readonly<Record<ReferencePolicy, string>> = {
  'read-only': 'No. Answers at once.',
  'execute-without-confirmation': 'No. Runs at once.',
  'requires-confirmation': 'Yes. Asks "Proceed?".',
  'chat-only': 'Not a game order.',
};

const cell = (text: string): string => text.replace(/[\\|]/g, '\\$&');

function kindOf(entry: ReferenceEntry): string {
  const kind = entry.expects?.kind;
  return typeof kind === 'string' ? `\`${kind}\`` : 'chat';
}

function engineOf(entry: ReferenceEntry): string {
  const unique = [...new Set(entry.engine ?? [])];
  return unique.length === 0 ? '—' : unique.map((action) => `\`${action}\``).join(', ');
}

function row(entry: ReferenceEntry): string {
  const phrases = entry.inputs.map((input) => `\`${cell(input)}\``).join(' · ');
  const after = entry.after === undefined ? '' : ` (after \`${cell(entry.after)}\`)`;
  const command = `**${cell(entry.name)}**<br>${kindOf(entry)}`;
  return `| ${command} | ${cell(entry.result)}${after} | ${engineOf(entry)} | ${CONFIRMS[entry.policy]} | ${phrases} |`;
}

function section(group: ReferenceGroup, entries: readonly ReferenceEntry[]): string[] {
  const rows = entries.filter((entry) => entry.group === group).map(row);
  if (rows.length === 0) return [];
  return [
    `## ${group}`,
    '',
    '| Command | What it does | Engine action | Confirms? | Say any of these (all mean the same) |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ];
}

function unsupportedSection(phrases: readonly UnsupportedPhrase[]): string[] {
  return [
    '## Not understood yet',
    '',
    'These look like commands, and some are listed as examples in the intent catalog, but StarBot does not',
    'turn them into a command today. A test fails when one starts to work, so this list stays true.',
    '',
    ...phrases.map((phrase) => `- \`${cell(phrase.input)}\`: ${phrase.why}.`),
    '',
    '## Suggesting an addition',
    '',
    'Send the phrase you would say, the screen you would say it on, and what you expect to happen.',
    'A new command is added with the `new-starbot-command` skill (`.claude/skills/new-starbot-command/SKILL.md`),',
    'which also adds it to this list.',
    '',
  ];
}

const INTRO = [
  '# StarBot commands',
  '',
  '<!-- Generated from src/test/starbot/commandReference.ts. Do not edit by hand. -->',
  '<!-- Regenerate: UPDATE_STARBOT_COMMANDS=1 npx vitest run src/test/starbot/commandReference.test.ts -->',
  '',
  'Every phrase below is run through the real StarBot parser and chat session by a unit test',
  '(`src/test/starbot/commandReference.test.ts`), so this list cannot drift from what StarBot does.',
  'Each row is one command. `Command` is the name StarBot uses inside (its `kind`), `Engine action` is what the',
  'game engine is asked to do, and the last column holds the phrases that trigger it. All phrases on a row mean the',
  'same thing; the first is the canonical form.',
  '',
  '## How StarBot reads a line',
  '',
  '- Case, punctuation, apostrophes and the words `please`, `the`, `my` and `a` do not matter:',
  "  `Status!` and `STATUS` are `status`; `what's the time?` and `WHATS TIME` are the same line.",
  '- Polite frames are dropped: `can you scan`, `could you scan`, `please scan`, `I want to mine iron`.',
  '- System, body and element names are matched by name, prefix or symbol, and close typos are corrected',
  '  (`mine Fe`, `mine iron`). Only systems and bodies you have charted can be named.',
  '- `ls` is the short form of `list` everywhere (`ls cargo` is `list cargo`).',
  '- Short common words (`time`, `date`, `route`, `chart`, `systems`, `clear`, `list`, `ls …`) are commands only',
  '  when they are the whole line. `route Kepler-186` plots a stop, and `advance time` still waits.',
  '- A question, a suggestion, a negation or an "if" never runs an order. `Can you clear?` says it is possible;',
  "  `Don't scan` does nothing. Questions about read-only things are answered at once.",
  '- Examples use the test sector: systems Sol and Kepler-186, the planet Earth, the element iron.',
  '',
];

/** The text of `docs/starbot/COMMANDS.md` for these entries. */
export function renderCommandReference(
  entries: readonly ReferenceEntry[],
  unsupported: readonly UnsupportedPhrase[]
): string {
  const sections = GROUP_ORDER.flatMap((group) => section(group, entries));
  return [...INTRO, ...sections, ...unsupportedSection(unsupported)].join('\n').trimEnd() + '\n';
}

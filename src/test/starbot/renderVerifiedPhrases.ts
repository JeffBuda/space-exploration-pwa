import { VERIFIED_CATEGORIES, type VerifiedPhrase } from './verifiedPhrases';

const cell = (text: string): string => text.replace(/[\\|]/g, '\\$&');

function commandOf(entry: VerifiedPhrase): string {
  if (entry.command === null) {
    return entry.sessionOutcome === undefined ? 'no command' : `session: ${entry.sessionOutcome}`;
  }
  const kind = entry.command.kind;
  const shown = typeof kind === 'string' ? `\`${kind}\`` : 'command';
  return entry.after === undefined ? shown : `${shown} (after \`${cell(entry.after)}\`)`;
}

function row(entry: VerifiedPhrase): string {
  const scenario = entry.scenario ?? 'base';
  const confirm =
    entry.policy === 'requires-confirmation'
      ? 'Asks first.'
      : entry.policy === 'read-only'
        ? 'Runs at once (read).'
        : '—';
  return `| \`${cell(entry.phrase)}\` | ${scenario} | ${commandOf(entry)} | ${confirm} | ${cell(entry.note)} |`;
}

/** The text of `docs/starbot/VERIFIED_PHRASES.md` for these phrases. */
export function renderVerifiedPhrases(phrases: readonly VerifiedPhrase[]): string {
  const sections = VERIFIED_CATEGORIES.flatMap((category) => {
    const rows = phrases.filter((entry) => entry.category === category).map(row);
    if (rows.length === 0) return [];
    return [
      `## ${category}`,
      '',
      '| Phrase | Scenario | Result | Confirms? | Edge case it pins down |',
      '| --- | --- | --- | --- | --- |',
      ...rows,
      '',
    ];
  });
  return (
    [
      '# StarBot verified phrases',
      '',
      '<!-- Generated from src/test/starbot/verifiedPhrases.ts. Do not edit by hand. -->',
      '<!-- Regenerate: UPDATE_VERIFIED_PHRASES=1 npx vitest run src/test/starbot/verifiedPhrases.test.ts -->',
      '',
      'Every phrase below is run through the real StarBot parser by a unit test',
      '(`src/test/starbot/verifiedPhrases.test.ts`), and confirmation answers through the chat session,',
      'so this list cannot drift from what StarBot does. These are the *variants* beyond the canonical',
      'phrases in [COMMANDS.md](COMMANDS.md): misspellings, dictated forms, spoken numbers, polite',
      'frames, questions, refusals and clarifications. `Result` is the command kind the phrase parses',
      'to (or `no command` when it must refuse, clarify, or stay unanswered). Scenarios are the test',
      'situations from `src/test/starbot/referenceStates.ts` (`base` is the hub of the test sector).',
      '',
      ...sections,
      '## Suggesting an addition',
      '',
      'Add the phrase to `src/test/starbot/verifiedPhrases.ts` with the command it should produce and',
      'the screen it should work on, then regenerate this file. A genuinely new command is added with',
      'the `new-starbot-command` skill (`.claude/skills/new-starbot-command/SKILL.md`), which also adds',
      'it to [COMMANDS.md](COMMANDS.md).',
      '',
    ]
      .join('\n')
      .trimEnd() + '\n'
  );
}

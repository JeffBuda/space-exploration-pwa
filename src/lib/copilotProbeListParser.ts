/**
 * Probe list questions: "list lost probes", "how many probes are flying?", "which probes have lost
 * contact?" (by state) and "which probes found iron?" (by element). A state word is required, so a
 * plain "list probes" or "how many probes do I have" stays the probe summary. Every result is
 * read-only. Pure.
 */
import { ELEMENTS } from '@/lib/elements';
import type { ProbeListCommand, ProbeListFilter } from './copilotProbeTypes';

type StateFilter = Exclude<ProbeListFilter, 'all'>;

const STATE_WORDS: readonly (readonly [StateFilter, string])[] = [
  ['flying', 'flying|in flight|in-flight|traveling|travelling'],
  ['faulted', 'faulted|faulty|broken'],
  ['lost', 'lost contact|lost|dead|retired'],
  ['active', 'active|live'],
];

const STATE_BY_WORD = new Map<string, StateFilter>(
  STATE_WORDS.flatMap(([filter, words]) =>
    words.split('|').map((word): [string, StateFilter] => [word, filter])
  )
);

const ANY_STATE = STATE_WORDS.map(([, words]) => words).join('|');
const LIST_LEAD = '(?:(?:list|show|show me|show all|list all|ls) )?(?:my |the |all )?';

const STATE_TEMPLATES: readonly string[] = [
  `${LIST_LEAD}(${ANY_STATE}) probes?`,
  `which probes (?:are|have) (?:been )?(${ANY_STATE})`,
  `how many (?:of my )?(${ANY_STATE}) probes(?: do i have)?`,
  `how many probes (?:are |have |have i |did i )?(?:been )?(${ANY_STATE})`,
];

const ALL_PROBES = /^(?:list|show|ls) all (?:my )?probes$/;

const FOUND = '(?:found|find|discovered|discover|cataloged|catalog)';
const ELEMENT_NAMES = ELEMENTS.map((element) => element.name.toLowerCase());
const ELEMENT_TEMPLATES: readonly string[] = [
  `(?:which|what) probes? (?:has |have |did )?${FOUND} (${ELEMENT_NAMES.join('|')})`,
  `who ${FOUND} (${ELEMENT_NAMES.join('|')})`,
];

const STATE_PATTERNS = STATE_TEMPLATES.map((template) => new RegExp(`^${template}$`));
const ELEMENT_PATTERNS = ELEMENT_TEMPLATES.map((template) => new RegExp(`^${template}$`));

function firstGroup(patterns: readonly RegExp[], text: string): string | null {
  for (const pattern of patterns) {
    const group: string | undefined = pattern.exec(text)?.[1];
    if (group !== undefined) return group;
  }
  return null;
}

/** The probe list a clause asks for (already lower-cased and trimmed), or null. */
export function resolveProbeListQuestion(text: string): ProbeListCommand | null {
  if (ALL_PROBES.test(text)) return { kind: 'probe_list', filter: 'all' };
  const state = firstGroup(STATE_PATTERNS, text);
  const filter = state === null ? undefined : STATE_BY_WORD.get(state);
  if (filter !== undefined) return { kind: 'probe_list', filter };
  const element = firstGroup(ELEMENT_PATTERNS, text);
  if (element === null) return null;
  return { kind: 'probe_list', filter: 'all', elementNumber: ELEMENT_NAMES.indexOf(element) + 1 };
}

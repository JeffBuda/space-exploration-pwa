/**
 * Utterances the Co-Pilot does not handle yet, grouped by the cause seen in the benchmark run.
 * A listed row may fail. A row that starts passing must leave this list, or the benchmark
 * fails, so the list always matches what the Co-Pilot does.
 */
const GAPS: readonly (readonly [reason: string, ids: readonly string[]])[] = [
  [
    'the verb "select" is not read as navigation',
    ['direct_command-021', 'entity_after_verb-007', 'entity_before_verb-025'],
  ],
  [
    'an entity before the verb is not read as a command',
    [
      'entity_before_verb-002',
      'entity_before_verb-003',
      'entity_before_verb-010',
      'entity_before_verb-011',
      'entity_before_verb-017',
    ],
  ],
  ['the word "where" is read as a location question', ['entity_before_verb-001']],
  ['"buy two" with a tier first reads as a probe report', ['entity_before_verb-007']],
  [
    'the phrase is not in the intent catalog',
    [
      'indirect_command-006',
      'indirect_command-022',
      'entity_after_verb-021',
      'synonym_paraphrase-001',
      'synonym_paraphrase-002',
      'synonym_paraphrase-003',
      'synonym_paraphrase-004',
      'synonym_paraphrase-006',
      'synonym_paraphrase-007',
      'synonym_paraphrase-012',
      'synonym_paraphrase-026',
    ],
  ],
  [
    'the expected intent is not selected for this phrase on this screen',
    ['synonym_paraphrase-009', 'synonym_paraphrase-010', 'synonym_paraphrase-024'],
  ],
  ['the word "warp" wins over "drop out of warp"', ['synonym_paraphrase-011']],
  ['"show me where I am" is not read as a location check', ['indirect_command-016']],
  [
    'a leading "please," hides the "could you" request frame',
    ['polite_request-006', 'polite_request-009'],
  ],
  [
    '"select" is not a navigation verb, and "as" is read as the element arsenic',
    ['polite_request-017'],
  ],
  [
    'advisory wording is not in the suggestion list',
    [
      'suggestion_advisory-006',
      'suggestion_advisory-013',
      'suggestion_advisory-016',
      'suggestion_advisory-017',
      'suggestion_advisory-019',
      'suggestion_advisory-021',
      'suggestion_advisory-026',
    ],
  ],
  [
    'a question word at the start turns the advice into a question',
    ['suggestion_advisory-003', 'suggestion_advisory-015'],
  ],
  [
    'a singular "probe" is not read as a probe purchase',
    ['quantity_unit-004', 'quantity_unit-010'],
  ],
  ['a probe purchase with no tier reads as a probe report', ['quantity_unit-021']],
  [
    'the misspelled word is not matched',
    [
      'typo_misspelling-001',
      'typo_misspelling-002',
      'typo_misspelling-003',
      'typo_misspelling-004',
      'typo_misspelling-005',
      'typo_misspelling-006',
      'typo_misspelling-007',
      'typo_misspelling-008',
      'typo_misspelling-009',
      'typo_misspelling-011',
      'typo_misspelling-012',
      'typo_misspelling-013',
      'typo_misspelling-014',
      'typo_misspelling-015',
      'typo_misspelling-016',
      'typo_misspelling-017',
      'typo_misspelling-018',
      'typo_misspelling-019',
      'typo_misspelling-020',
      'typo_misspelling-021',
      'typo_misspelling-022',
      'typo_misspelling-023',
      'typo_misspelling-024',
      'typo_misspelling-025',
      'typo_misspelling-026',
    ],
  ],
  ['a prefix such as "Te" is proposed as a system', ['ambiguous_target-001']],
  [
    'an "or" choice is acted on, not asked about',
    [
      'ambiguous_target-004',
      'ambiguous_target-010',
      'ambiguous_target-017',
      'ambiguous_target-021',
      'ambiguous_intent-002',
    ],
  ],
  ['a vague target is acted on, not asked about', ['ambiguous_target-011', 'ambiguous_target-019']],
  ['a reference with no list behind it is acted on, not asked about', ['ambiguous_target-023']],
  [
    '"go there" after a proposal does not re-propose it',
    ['follow_up_reference-001', 'follow_up_reference-016'],
  ],
  ['"what about X" after a proposal does not propose the new target', ['follow_up_reference-010']],
  ['"forget it" does not drop the proposal', ['follow_up_reference-013']],
  ['"go back to that one" does not re-propose it', ['follow_up_reference-023']],
  ['"do that again" does not re-propose it', ['follow_up_reference-025']],
  ['"nah" does not cancel the proposal', ['confirm_cancel-023']],
  ['a compound line proposes its first clause', ['multi_clause-011', 'multi_clause-026']],
  [
    'an unsupported resource is read as a mining target',
    ['unsupported_capability-017', 'unsupported_capability-018'],
  ],
  ['an unsupported scope is read as a scan', ['unsupported_capability-019']],
  ['"save my game" is read as a route save', ['unsupported_capability-015']],
  [
    'an action word is read as a command when the target is hidden or unnamed',
    [
      'fog_hidden_target-003',
      'fog_hidden_target-009',
      'fog_hidden_target-020',
      'fog_hidden_target-021',
      'fog_hidden_target-022',
    ],
  ],
  ['"where is X" answers with the current location', ['fog_hidden_target-004']],
];

export const NLU_KNOWN_GAPS: ReadonlyMap<string, string> = new Map(
  GAPS.flatMap(([reason, ids]) => ids.map((id) => [id, reason] as const))
);

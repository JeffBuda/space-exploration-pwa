/** Example phrases of the intent ledger, and the matcher that proves each parses back (INT-002, GRD-032). */

import { ledgerIntents } from './ledgerView';
import { META_INTENTS } from './metaIntents';

const SLOT = /<[a-z]+>/g;
const SLOT_PATTERN = '(.+)';

function normalize(utterance: string): string {
  return utterance.trim().toLowerCase().replace(/\s+/g, ' ');
}

function escapeLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patternOf(example: string): RegExp {
  const literals = normalize(example).split(SLOT).map(escapeLiteral);
  return new RegExp(`^${literals.join(SLOT_PATTERN)}$`);
}

export interface ExampleSet {
  readonly key: string;
  readonly examples: readonly string[];
}

/** Every example phrase by owner: a ledger action key, or `meta:<name>` for a reserved command. */
export function exampleSets(): readonly ExampleSet[] {
  return [
    ...ledgerIntents().map(({ key, intent }) => ({ key, examples: intent.examples })),
    ...META_INTENTS.map(({ name, examples }) => ({ key: `meta:${name}`, examples })),
  ];
}

/** Keys of every intent that has an example matching the utterance. */
export function matchExamples(utterance: string): readonly string[] {
  const text = normalize(utterance);
  return exampleSets()
    .filter(({ examples }) => examples.some((example) => patternOf(example).test(text)))
    .map(({ key }) => key);
}

/** An example with each `<slot>` replaced by a sample word. */
export function fillSlots(example: string, sample = 'sample'): string {
  return example.replace(SLOT, sample);
}

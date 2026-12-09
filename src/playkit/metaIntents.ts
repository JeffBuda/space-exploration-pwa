/** Reserved global commands (D-025, DLG-006): reads with no engine action, legal in every state. */

import { speak } from './sanitizer';
import type { MetaIntent } from './types';

export const META_INTENTS: readonly MetaIntent[] = [
  {
    name: 'stop',
    risk: 'read',
    examples: ['stop'],
    speechTemplate: () => speak('Stopped. Nothing else will run.'),
  },
  {
    name: 'repeat',
    risk: 'read',
    examples: ['repeat', 'say again'],
    speechTemplate: () => speak('Repeat the last message.'),
  },
  {
    name: 'more',
    risk: 'read',
    examples: ['more', 'next page'],
    speechTemplate: () => speak('Show the next items.'),
  },
  {
    name: 'options',
    risk: 'read',
    examples: ['options', 'what can i do'],
    speechTemplate: () => speak('List what you can do now.'),
  },
  {
    name: 'help',
    risk: 'read',
    examples: ['help'],
    speechTemplate: () => speak('Give a hint for the current situation.'),
  },
  {
    name: 'status',
    risk: 'read',
    examples: ['status', 'where am i'],
    speechTemplate: () => speak('Report ship status.'),
  },
];

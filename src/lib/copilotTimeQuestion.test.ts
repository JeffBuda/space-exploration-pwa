import { describe, expect, it } from 'vitest';
import { readTimeQuestion, withoutQuestionTiming } from './copilotTimeQuestion';

describe('a timing question that names its "when" clause', () => {
  it.each([
    ['when was magellan-1 launched', 'when was magellan-1 launched'],
    ['when will we arrive', 'when will we arrive'],
    ['when did probe 2 get lost?', 'when did probe 2 get lost?'],
    ['when can i afford a probe', 'when can i afford a probe'],
    ["when's the next pirate lane", 'when is the next pirate lane'],
    ['do you know when magellan-1 was launched', 'when magellan-1 was launched'],
    ['do you happen to know when we arrive', 'when do we arrive'],
    ['i want to know when probe 2 lost contact', 'when probe 2 lost contact'],
    ["i'm wondering when it ends", 'when it ends'],
    ['any idea when we get there', 'when do we get there'],
    ['i wonder when i go bankrupt', 'when do i go bankrupt'],
    ['do you know when we will arrive', 'when will we arrive'],
    ['can you tell me when we have arrived', 'when we have arrived'],
    ['can you tell me when probe 2 will arrive', 'when probe 2 will arrive'],
    ['could you please tell me when was it launched', 'when was it launched'],
    ['tell me when was probe 2 launched', 'when was probe 2 launched'],
    ['tell me when probe 2 was launched', 'when probe 2 was launched'],
    ['let me know when probe 2 will arrive', 'when probe 2 will arrive'],
    ["tell me when we'll arrive", 'when will we arrive'],
  ])('%s asks %s', (text, when) => {
    expect(readTimeQuestion(text)).toEqual({ when });
  });
});

describe('a timing word that only places another question in time', () => {
  it.each([
    'what happened after the pirates hit us',
    'what do i do once i am in orbit',
    'what happens when i scan',
    'where was probe 2 when it got lost',
    'which probe found iron after it reached tesla',
    'who found iron once we left',
    'how did the scan go when we landed',
    'did probe 2 find iron after it reached tesla',
    'was tesla scanned when we arrived',
  ])('%s has no "when" clause to answer', (text) => {
    expect(readTimeQuestion(text)).toEqual({ when: null });
  });
});

describe('a line where the timing word joins a condition', () => {
  it.each([
    'when i land, mine iron',
    'when the scan finishes, warp',
    'when ready, warp',
    'when there is iron here, mine it',
    'when we arrive scan',
    'take off when the mine is full',
    'scan when we land',
    'tell me when probe 2 arrives',
    'let me know when the scan finishes',
    'tell me when we have arrived',
    'once we orbit, scan',
    'after i scan, take off',
    'can i scan when i land',
    'should i warp once i have energy',
    'is it safe to land when i am low',
    'how about scanning when we land',
    'what if i scan',
    'scan',
  ])('%s stays a condition', (text) => {
    expect(readTimeQuestion(text)).toBeNull();
  });
});

describe('the line without the timing word the question uses', () => {
  it('drops only the question\'s own "when", so an "if" still makes it a condition', () => {
    const text = 'when was probe 2 launched, and if so scan';
    const question = readTimeQuestion(text);
    if (question === null) throw new Error('not a timing question');
    const rest = withoutQuestionTiming(text, question);
    expect(rest).not.toMatch(/\bwhen\b/);
    expect(rest).toMatch(/\bif\b/);
  });

  it('drops every timing word of a question that only places another question in time', () => {
    const text = 'what do i do once i am in orbit when we leave';
    const question = readTimeQuestion(text);
    if (question === null) throw new Error('not a timing question');
    expect(withoutQuestionTiming(text, question)).not.toMatch(/\b(?:when|once|after)\b/);
  });
});

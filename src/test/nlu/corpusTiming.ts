import { conditional, probeRow, question, type RowSpec } from './nluRows';

const UNANSWERED = "can't answer that timing question";

/** A timing question nothing answers: refused in plain words, never read as another question. */
function unanswered(input: string, scenario = 'hub-sol'): RowSpec {
  return question(input, { outcome: 'none', scenario, replyIncludes: UNANSWERED });
}

/** A "when", "once" or "after" that opens a condition: still refused, and the reply names the word. */
function stillCondition(input: string, word: string, scenario = 'hub-sol'): RowSpec {
  return conditional(input, { outcome: 'none', scenario, replyIncludes: `can't act on '${word}'` });
}

/** "When …" asked as a question: answered when the game records it, refused when it does not. */
export const TIMING_QUESTION_ROWS: readonly RowSpec[] = [
  probeRow(question, 'When was Aldrin-1 launched?', 'probe_detail', 'launched from Sol'),
  probeRow(question, 'When will Amundsen-1 arrive?', 'probe_detail', 'reaches'),
  probeRow(question, 'When did Aldrin-1 lose contact?', 'probe_detail', 'in flight'),
  probeRow(question, 'Do you know when Aldrin-1 was launched?', 'probe_detail', 'launched from'),
  probeRow(question, 'Tell me when Amundsen-1 was launched.', 'probe_detail', 'launched from'),
  question('When will we arrive?', { outcome: 'none', replyIncludes: 'You are in' }),
  question('Can you tell me when we arrive?', { outcome: 'none', replyIncludes: 'You are in' }),
  unanswered('When can I afford 2 probes?', 'market'),
  unanswered('When can I afford a probe, buy one.', 'market'),
  unanswered('When is it safe, warp to Tesla.'),
  unanswered('When does mining finish, take off.', 'landed'),
  unanswered('What do I do once I am in orbit?'),
  unanswered('What happened after the pirates hit us?'),
];

/** Lines whose timing word joins a condition, next to the questions above that look alike. */
export const TIMING_CONDITION_ROWS: readonly RowSpec[] = [
  stillCondition('Tell me when Amundsen-1 arrives.', 'when', 'probes-flying'),
  stillCondition('When ready, warp.', 'when'),
  stillCondition('Can I scan when I land?', 'when'),
  stillCondition('After I scan, take off.', 'after'),
];

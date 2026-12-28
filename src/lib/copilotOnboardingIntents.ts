/**
 * Deterministic detection of onboarding questions ("who are you", "how do I win",
 * "what should I do", "I'm stuck"…). Pure regular expressions over one clause, no state: a phrase
 * only counts when it opens the clause (after greetings or "can you / tell me"), so a
 * command later in the same sentence is never swallowed by a question.
 */
import { matchesWordsFuzzy } from './copilotMatch';
import type { HowToTopic, OnboardingCommand } from './copilotTypes';

/** Optional greetings, polite lead-ins and question wrappers before the real question. */
const LEAD_IN =
  /^(?:(?:hi|hey|hello|yo|greetings|ok|okay|so|well|um|uh)[\s,]+)*(?:(?:can|could|would|will) you (?:please )?(?:tell me |help me |explain )?|please |tell me |i (?:want|need) to know )?/;

const WIN_QUESTION =
  /(?:how (?:do|can|to|should) (?:i|we) (?:win|beat|finish|complete)|how to (?:win|beat|finish)|win conditions?|winning conditions?|what(?:'s| is| are) (?:the|my|your) (?:win|goal|objective)|goal|win)(?=$|[\s?!.,])/;

const IDENTITY_QUESTION =
  /(?:who|what) are you|are you (?:an? |the )?(?:ai|a\.i\.|llm|bot|chat ?bot|robot|real|human|language model|computer|program|machine|alive|sentient|conscious)\b|what(?:'s| is) your name|who am i (?:talking|speaking) (?:to|with)/;

const LOCATION_QUESTION =
  /where am i|where are we|current location|what(?:'s| is) (?:my|our|the current) location|what system (?:is this|am i in|are we in|is here)/;

const HOWTO_QUESTION =
  /how (?:do|can|should) (?:i|we)\b|how to\b|how does (?:this|it) work|how do (?:contracts?|they) work|what should i do|what do i do|what now|what'?s next|what next|next step|where do i start|get started/;

/** "I'm stuck", "give me a hint": a request for a nudge that grows when it is repeated. */
const HINT_REQUEST =
  /(?:(?:i'?m|i am|we'?re|we are) (?:still |really |totally )?stuck|(?:give|get|show) (?:me|us) (?:a |another |one |the )?(?:little |small |more specific )?hints?|(?:any|another|a) hints?|(?:i |we )?need (?:a )?hints?|how (?:can|do|could) (?:i|we) (?:make )?progress|help me (?:make )?progress|(?:i |we )?(?:don'?t|do not) know what to do)(?=$|[\s?!.,])/;

/** The ways a player asks for the move itself: "what should I do next?", "what do you suggest?". */
const NEXT_MOVE_PHRASES: readonly string[] = [
  'what (?:should|do|can|could) (?:i|we) do(?: (?:next|now))?',
  'what do i do',
  'what now',
  "what'?s next",
  'what next',
  "(?:what'?s|what is) (?:the |my |our )?(?:next )?best (?:next )?(?:course of action|move|step|action|thing|bet|option)",
  'best (?:next )?(?:move|step)',
  'next (?:move|step)',
  'where do i start',
  'get started',
  '(?:just )?tell me (?:exactly )?what to do',
  'what exactly should i do',
  'what (?:do|would|should) you (?:suggest|recommend|advise|propose)(?: (?:next|now|we do|i do))?',
  'what would you do(?: (?:next|now|here))?',
  '(?:do you have |have you got |got )?(?:any|some) (?:suggestions?|recommendations?|ideas?|advice)',
  'what (?:are|is) (?:my|our|the) (?:next )?(?:moves|steps)',
  'what else (?:can|could|should) (?:i|we) do',
  "(?:what'?s|what is) (?:the|our|my) plan",
  '(?:make|give|build|come up with|draw up) (?:me |us )?(?:a |the )?(?:game )?plan',
  'plan (?:out )?(?:my|our|the) next (?:few )?(?:moves?|steps?|actions?)',
];

/** "What should I do next?": a request for the move itself. */
const NEXT_MOVE_REQUEST = new RegExp(`(?:${NEXT_MOVE_PHRASES.join('|')})(?=$|[\\s?!.,])`);

/** First matching topic wins; `next` is used when the question names no action. */
const TOPIC_WORDS: readonly (readonly [HowToTopic, RegExp])[] = [
  ['contracts', /\bcontracts?\b|\bjob board\b/],
  ['scan', /\bscan(?:s|ning)?\b/],
  ['mine', /\b(?:mine|mining|extract|extraction|harvest)\b/],
  ['trade', /\b(?:trade|trading|buy|sell|market|shop|profit)\b/],
  ['route', /\b(?:route|routes|plot|navigate|path|select|lane|lanes|hyperlane)\b/],
  ['warp', /\b(?:warp|jump|travel|fly|hop|get to|go to)\b/],
];

/**
 * The advice templates, word by word. A typo'd short word ("di" for "do") counts only when
 * the rest of the template matches exactly — the anchor rule in `matchesWordsFuzzy`.
 */
const ADVICE_TEMPLATES: readonly (readonly string[])[] = [
  ['what', 'should', 'i', 'do', 'next'],
  ['what', 'should', 'i', 'do', 'now'],
  ['what', 'should', 'we', 'do', 'next'],
  ['what', 'do', 'i', 'do', 'next'],
  ['what', 'can', 'i', 'do', 'next'],
  ['what', 'could', 'i', 'do', 'next'],
  ['what', 'should', 'i', 'do'],
  ['what', 'do', 'i', 'do'],
  ['what', 'now'],
  ['what', 'next'],
];

/** Normalize apostrophes and case so one set of patterns covers `What's` and `what’s`. */
function normalize(clause: string): string {
  return clause.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}

function howToTopic(text: string): HowToTopic {
  return TOPIC_WORDS.find(([, pattern]) => pattern.test(text))?.[0] ?? 'next';
}

/**
 * A typo-tolerant advice ask ("what should i di next"), anchored where the exact patterns
 * anchor: after the same lead-ins, never later in the clause. `null` when no template fits.
 */
function fuzzyAdviceCommand(text: string): OnboardingCommand | null {
  const leadIn = LEAD_IN.exec(text)?.[0] ?? '';
  const rest = text.slice(leadIn.length);
  const words = rest
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (!ADVICE_TEMPLATES.some((template) => matchesWordsFuzzy(template, words, true))) return null;
  const topic = howToTopic(rest);
  return topic === 'next' ? { kind: 'advice', ask: 'next' } : { kind: 'howto', topic };
}

function anchored(pattern: RegExp, text: string): boolean {
  return new RegExp(LEAD_IN.source + pattern.source).test(text);
}

/**
 * The onboarding question a clause asks, or `null` when it is not one. Order matters:
 * "how do I win" is a win question, not how-to guidance.
 */
export function detectOnboardingCommand(clause: string): OnboardingCommand | null {
  const text = normalize(clause);
  if (anchored(WIN_QUESTION, text)) return { kind: 'win' };
  if (anchored(IDENTITY_QUESTION, text)) return { kind: 'identity' };
  if (anchored(LOCATION_QUESTION, text)) return { kind: 'location' };
  if (anchored(HINT_REQUEST, text)) return { kind: 'advice', ask: 'hint' };
  if (anchored(NEXT_MOVE_REQUEST, text) && howToTopic(text) === 'next') {
    return { kind: 'advice', ask: 'next' };
  }
  if (anchored(HOWTO_QUESTION, text)) return { kind: 'howto', topic: howToTopic(text) };
  return fuzzyAdviceCommand(text);
}

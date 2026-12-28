/** The facts about a speech voice that StarBot's choices rest on. */
export interface SpeechVoiceInfo {
  readonly voiceURI: string;
  readonly name: string;
  /** BCP-47 tag; Android writes it with an underscore (`en_US`). */
  readonly lang: string;
  /** True for a voice installed on the device, false for one that streams from a server. */
  readonly localService: boolean;
}

const ENGLISH = /^en([-_]|$)/i;
const US_ENGLISH = /^en[-_]us/i;
/** Names of the natural-sounding voices the major platforms ship. */
const NATURAL_VOICE = /samantha|ava|allison|siri|aria|guy|jenny|natural|enhanced|premium/i;
/** Joke and low-quality voices that make a poor ship computer. */
const POOR_VOICE =
  /compact|espeak|novelty|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|organ|trinoids|whisper|wobble|zarvox/i;

const US_ENGLISH_SCORE = 40;
const OTHER_ENGLISH_SCORE = 25;
const ON_DEVICE_SCORE = 20;
const NATURAL_SCORE = 30;
const POOR_PENALTY = 40;

/** How good a voice is for StarBot: English, installed on the device, natural, and no novelty act. */
export function scoreVoice(voice: SpeechVoiceInfo): number {
  let score = 0;
  if (US_ENGLISH.test(voice.lang)) score += US_ENGLISH_SCORE;
  else if (ENGLISH.test(voice.lang)) score += OTHER_ENGLISH_SCORE;
  if (voice.localService) score += ON_DEVICE_SCORE;
  if (NATURAL_VOICE.test(voice.name)) score += NATURAL_SCORE;
  if (POOR_VOICE.test(voice.name)) score -= POOR_PENALTY;
  return score;
}

/**
 * The voices worth offering, best first. StarBot speaks English, so other languages are left out
 * whenever the device has any English voice at all.
 */
export function rankVoices(voices: readonly SpeechVoiceInfo[]): SpeechVoiceInfo[] {
  const english = voices.filter((voice) => ENGLISH.test(voice.lang));
  const offered = english.length > 0 ? english : voices;
  return [...offered].sort((a, b) => scoreVoice(b) - scoreVoice(a) || a.name.localeCompare(b.name));
}

/** The voice the player chose, or the best one when they have not chosen (or it is gone). */
export function resolveVoice(
  voices: readonly SpeechVoiceInfo[],
  voiceUri: string | null
): SpeechVoiceInfo | null {
  const ranked = rankVoices(voices);
  return ranked.find((voice) => voice.voiceURI === voiceUri) ?? ranked.at(0) ?? null;
}

/** `Samantha (en-US)`, with a note for voices that need a connection. */
export function voiceLabel(voice: SpeechVoiceInfo): string {
  return `${voice.name} (${voice.lang.replace('_', '-')}${voice.localService ? '' : ', online'})`;
}

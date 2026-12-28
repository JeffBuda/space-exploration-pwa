import { isRecord } from './records';

/**
 * The text of a speech pipeline result, which is `{ text }` or a list of them.
 * Anything else reads as no speech.
 */
export function extractTranscriptText(result: unknown): string {
  const first: unknown = Array.isArray(result) ? result[0] : result;
  if (!isRecord(first)) return '';
  const { text } = first;
  return typeof text === 'string' ? text : '';
}

/**
 * Sound-effect and caption tags Whisper writes for non-speech: `[BLANK_AUDIO]`, `(music)`, `*sigh*`.
 * The length cap keeps an unclosed bracket from rescanning the rest of the text.
 */
const ANNOTATION = /\[[^\]]{0,200}\]|\([^)]{0,200}\)|\*[^*]{0,200}\*/g;
const MUSIC_GLYPHS = /[♪♫♬]/g;
/** What Whisper emits for silence and noise, which is never a command. */
const PHANTOM = /^\W*(?:you|bye)\W*$/i;

/**
 * Whisper text made ready for StarBot's parser: caption tags and music notes removed, spacing
 * collapsed, and lone filler that Whisper invents for silence dropped. Empty means no speech.
 */
export function cleanTranscript(raw: string): string {
  const text = raw.replace(ANNOTATION, ' ').replace(MUSIC_GLYPHS, ' ').replace(/\s+/g, ' ').trim();
  return PHANTOM.test(text) ? '' : text;
}

/**
 * Structural view of the Web Speech API surface the voice session uses. TypeScript's
 * DOM lib does not declare the constructors, so they are declared here and feature-
 * detected at runtime; nothing in this module touches a live recognition instance.
 */

/**
 * Minimal structural view of the Web Speech API (`SpeechRecognition` /
 * `webkitSpeechRecognition`), which TypeScript's DOM lib does not declare a
 * constructor for. Only the members this hook configures and observes.
 */
export interface RecognitionAlternativeLike {
  readonly transcript: string;
  /** 0..1 speech confidence when the browser reports one (often absent on mobile Safari). */
  readonly confidence?: number;
}
export interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): RecognitionAlternativeLike;
  [index: number]: RecognitionAlternativeLike;
}
export interface RecognitionResultListLike {
  readonly length: number;
  item(index: number): RecognitionResultLike;
  [index: number]: RecognitionResultLike;
}
export interface RecognitionResultEventLike {
  readonly resultIndex: number;
  readonly results: RecognitionResultListLike;
}
export interface RecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}
export interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionResultEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  /** Audio pipeline lifecycle (optional: absent in some engines/tests). */
  onaudiostart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  onaudioend?: (() => void) | null;
  onnomatch?: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
export type RecognitionConstructor = new () => RecognitionLike;

declare global {
  interface Window {
    /** Standard Web Speech constructor (absent from TS's DOM lib); guarded by feature detection. */
    SpeechRecognition?: RecognitionConstructor;
    /** Safari/Chrome prefixed twin of `SpeechRecognition`. */
    webkitSpeechRecognition?: RecognitionConstructor;
  }
}

type RecognitionKind = 'SpeechRecognition' | 'webkitSpeechRecognition';

export function getRecognitionConstructor(): {
  ctor: RecognitionConstructor;
  kind: RecognitionKind;
} | null {
  if (typeof window === 'undefined') return null;
  if (typeof window.SpeechRecognition === 'function') {
    return { ctor: window.SpeechRecognition, kind: 'SpeechRecognition' };
  }
  if (typeof window.webkitSpeechRecognition === 'function') {
    return { ctor: window.webkitSpeechRecognition, kind: 'webkitSpeechRecognition' };
  }
  return null;
}

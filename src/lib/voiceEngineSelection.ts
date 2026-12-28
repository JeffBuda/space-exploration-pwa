export type VoiceEngineKind = 'on-device' | 'web-speech';

/** What the browser reports, read once by the hook layer so this module stays pure. */
export interface VoiceEnvironment {
  readonly userAgent: string;
  readonly maxTouchPoints: number;
  /** `location.search`, for the `?voice=` override. */
  readonly search: string;
  /** `getUserMedia` and `MediaRecorder` exist. */
  readonly canRecordAudio: boolean;
  /** `WebAssembly` exists, which the model needs. */
  readonly canRunWasm: boolean;
}

const IOS_DEVICE = /\b(iPhone|iPad|iPod)\b/;
const DESKTOP_STYLE_IPAD = /\bMacintosh\b/;

/**
 * Every browser on iOS and iPadOS is WebKit underneath (Chrome and Firefox included), and iPadOS
 * 13+ identifies as a Mac, so a Mac with a touch screen is an iPad.
 */
export function isIosWebKit(env: Pick<VoiceEnvironment, 'userAgent' | 'maxTouchPoints'>): boolean {
  if (IOS_DEVICE.test(env.userAgent)) return true;
  return DESKTOP_STYLE_IPAD.test(env.userAgent) && env.maxTouchPoints > 1;
}

export function canRunOnDeviceVoice(
  env: Pick<VoiceEnvironment, 'canRecordAudio' | 'canRunWasm'>
): boolean {
  return env.canRecordAudio && env.canRunWasm;
}

function overrideFrom(search: string): VoiceEngineKind | null {
  const value = new URLSearchParams(search).get('voice');
  return value === 'on-device' || value === 'web-speech' ? value : null;
}

/**
 * On-device recognition replaces Web Speech on iOS only. `?voice=on-device` or
 * `?voice=web-speech` forces an engine on any device, for testing on a desktop browser.
 */
export function pickVoiceEngine(env: VoiceEnvironment): VoiceEngineKind {
  const forced = overrideFrom(env.search);
  const wanted = forced ?? (isIosWebKit(env) ? 'on-device' : 'web-speech');
  return wanted === 'on-device' && canRunOnDeviceVoice(env) ? 'on-device' : 'web-speech';
}

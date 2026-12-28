import { describe, expect, it } from 'vitest';
import {
  canRunOnDeviceVoice,
  isIosWebKit,
  pickVoiceEngine,
  type VoiceEnvironment,
} from './voiceEngineSelection';

const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

const capable: VoiceEnvironment = {
  userAgent: WINDOWS_CHROME,
  maxTouchPoints: 0,
  search: '',
  canRecordAudio: true,
  canRunWasm: true,
};

describe('isIosWebKit', () => {
  it('recognises iPhone, iPad and iPod user agents, whatever the browser name', () => {
    expect(isIosWebKit({ userAgent: IPHONE_CHROME, maxTouchPoints: 5 })).toBe(true);
    expect(isIosWebKit({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0)', maxTouchPoints: 5 })).toBe(
      true
    );
    expect(isIosWebKit({ userAgent: 'Mozilla/5.0 (iPod touch)', maxTouchPoints: 5 })).toBe(true);
  });

  it('treats a Mac with a touch screen as an iPad, and a Mac without one as a Mac', () => {
    expect(isIosWebKit({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5 })).toBe(true);
    expect(isIosWebKit({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0 })).toBe(false);
  });

  it('leaves other platforms alone', () => {
    expect(isIosWebKit({ userAgent: WINDOWS_CHROME, maxTouchPoints: 10 })).toBe(false);
  });
});

describe('canRunOnDeviceVoice', () => {
  it('needs both recording and WebAssembly', () => {
    expect(canRunOnDeviceVoice(capable)).toBe(true);
    expect(canRunOnDeviceVoice({ ...capable, canRecordAudio: false })).toBe(false);
    expect(canRunOnDeviceVoice({ ...capable, canRunWasm: false })).toBe(false);
  });
});

describe('pickVoiceEngine', () => {
  it('uses the on-device engine on iOS', () => {
    expect(pickVoiceEngine({ ...capable, userAgent: IPHONE_CHROME, maxTouchPoints: 5 })).toBe(
      'on-device'
    );
  });

  it('keeps Web Speech on every other platform', () => {
    expect(pickVoiceEngine(capable)).toBe('web-speech');
  });

  it('falls back to Web Speech on iOS when the browser cannot record or run WebAssembly', () => {
    const ios = { ...capable, userAgent: IPHONE_CHROME, maxTouchPoints: 5 };
    expect(pickVoiceEngine({ ...ios, canRecordAudio: false })).toBe('web-speech');
    expect(pickVoiceEngine({ ...ios, canRunWasm: false })).toBe('web-speech');
  });

  it('lets ?voice= force either engine for testing', () => {
    expect(pickVoiceEngine({ ...capable, search: '?voice=on-device' })).toBe('on-device');
    const ios = { ...capable, userAgent: IPHONE_CHROME, maxTouchPoints: 5 };
    expect(pickVoiceEngine({ ...ios, search: '?voice=web-speech' })).toBe('web-speech');
  });

  it('ignores an unknown ?voice= value and refuses a forced engine the browser cannot run', () => {
    expect(pickVoiceEngine({ ...capable, search: '?voice=banana' })).toBe('web-speech');
    expect(pickVoiceEngine({ ...capable, search: '?voice=on-device', canRunWasm: false })).toBe(
      'web-speech'
    );
  });
});

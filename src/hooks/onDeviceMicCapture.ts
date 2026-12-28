import { noop } from '@/lib/noop';
import { resampleMono } from '@/lib/voiceAudio';
import { VOICE_SAMPLE_RATE } from '@/lib/voiceModel';
import type { AudioCapture, MicTake } from './onDeviceVoiceTypes';

/** Recorder chunks arrive this often, so a stop never waits on a long buffer. */
const RECORDER_TIMESLICE_MS = 250;

function releaseStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}

/**
 * Decodes the recorded container (AAC in MP4 on iOS) to 16 kHz mono. The browser decodes at its
 * own rate, and the resampler brings it to the model's rate.
 */
async function decodeRecording(blob: Blob): Promise<Float32Array> {
  if (blob.size === 0) return new Float32Array(0);
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    return resampleMono(decoded.getChannelData(0), decoded.sampleRate, VOICE_SAMPLE_RATE);
  } finally {
    await context.close().catch(noop);
  }
}

function waitForRecorderStop(recorder: MediaRecorder): Promise<void> {
  return new Promise((resolve) => {
    recorder.onstop = () => {
      resolve();
    };
    recorder.onerror = () => {
      resolve();
    };
    if (recorder.state !== 'inactive') recorder.stop();
    else resolve();
  });
}

function recordTake(stream: MediaStream): MicTake {
  const recorder = new MediaRecorder(stream);
  const parts: Blob[] = [];
  recorder.ondataavailable = (event) => {
    parts.push(event.data);
  };
  recorder.start(RECORDER_TIMESLICE_MS);
  return {
    stop: async () => {
      await waitForRecorderStop(recorder);
      releaseStream(stream);
      return decodeRecording(new Blob(parts, { type: recorder.mimeType }));
    },
    cancel: () => {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') recorder.stop();
      releaseStream(stream);
    },
  };
}

/**
 * Records one take per call with `MediaRecorder`, the capture path the iPhone test used for 19
 * takes without a failure. The stream is acquired and released per take.
 */
export const micCapture: AudioCapture = {
  begin: async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
    try {
      return recordTake(stream);
    } catch (error) {
      releaseStream(stream);
      throw error;
    }
  },
};

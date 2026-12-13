/** Leaf types for the Signal Jammer minigame. Frequency is in tenths of Hz so the sim is all integers. */

export interface JammerWave {
  /** Frequency in tenths of Hz. */
  readonly frequencyTenths: number;
  /** Wave height as a whole percent of full height. */
  readonly amplitudePercent: number;
}

export interface JammerConfig {
  readonly wave: JammerWave;
  /** Each axis must land within this percentage of the carrier. */
  readonly tolerancePercent: number;
  /** Fixed steps the jamming window stays open. */
  readonly windowSteps: number;
  /** Frequency dial step in tenths of Hz; the sim snaps tuning to this grid. */
  readonly frequencyStepTenths: number;
  /** Amplitude dial step in percent; the sim snaps tuning to this grid. */
  readonly amplitudeStepPercent: number;
}

export type JammerMode = 'TUNING' | 'JAMMED' | 'TIMED_OUT';

export interface JammerSimState extends JammerWave {
  readonly mode: JammerMode;
  /** Fixed steps run so far. */
  readonly step: number;
  /** False (a flat green line) until the first adjustment. */
  readonly engaged: boolean;
}

/** What a slider move logs: the jammer's new tuning. */
export type JammerInput = JammerWave;

/** Which axes of the jammer currently sit within tolerance of the carrier. */
export interface JammerLocks {
  readonly frequency: boolean;
  readonly amplitude: boolean;
}

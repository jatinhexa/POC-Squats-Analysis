// Post-recording quality check limits (Module 6) and recording control.

export const QUALITY_CONFIG = {
  /** Live lite-model rate while recording (0 = every preview frame the phone can manage) */
  liveFpsRecording: 0,
  /** Countdown before recording (s) */
  countdownSec: 3,
  /** Auto-stop once the participant has been standing again for this long */
  autoStopHoldMs: 1000,
  /** Safety limit for one recording */
  maxRecordingMs: 20_000,
  /** Full body: allowed fraction of frames where a required landmark is missing / out of frame */
  maxBadFrameFraction: 0.03,
  /** Correct view: minimum fraction of frames classified as the expected view */
  minCorrectViewFraction: 0.8,
  /** One person: allowed fraction of frames with more than one person */
  maxMultiPersonFraction: 0.02,
  /** Baseline: minimum standing time before the descent (ms) */
  minBaselineMs: 500,
  /** Standing end: minimum standing time after the rep (ms) */
  minStandingEndMs: 300,
  /** Phone stayed still: max acceleration std-dev during recording (m/s²) */
  maxMotionStd: 0.35,
  /** Expected reps per view (client question Q1: 1 per the brief) */
  expectedReps: 1,
};

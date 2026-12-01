// Live framing check limits (Module 5). Starting values; tuned on test clips (Module 14).

export const FRAMING_CONFIG = {
  /** Live lite-model rate while framing (inferences per second) */
  liveFpsFraming: 12,
  /** Minimum MediaPipe visibility for a required landmark */
  minVisibility: 0.6,
  /** Required landmarks must sit at least this fraction inside every frame edge */
  edgeMargin: 0.04,
  /** Body (top of wrists/head to lowest heel/toe) as a fraction of frame height */
  minBodyHeight: 0.65,
  maxBodyHeight: 0.9,
  /** Body centre must lie within this fraction of the width around the middle */
  centreBand: 0.3,
  /**
   * View check: (shoulder width + hip width) / 2 / torso length.
   * Typical adult facing the camera ≈ 0.55-0.65; side-on ≈ 0.05-0.2. Tune on test clips.
   */
  sideMaxWidthRatio: 0.3,
  frontMinWidthRatio: 0.45,
  /** Phone level limits (degrees) */
  maxRollDeg: 2,
  maxPitchDeg: 5,
  /** Phone still: acceleration std-dev over the last second (m/s²) */
  maxMotionStd: 0.15,
  /** Lighting (0..255 luma): advisory only */
  minBrightness: 55,
  maxBacklightDiff: 60,
  /** A check must hold this long before its state changes (anti-flicker) */
  debounceMs: 500,
  /** All blocking checks must pass continuously this long to become Ready */
  readyHoldMs: 1500,
  /** Minimum gap between spoken instructions */
  voiceIntervalMs: 3500,
};

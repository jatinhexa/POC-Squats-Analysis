// Movement detection and analysis settings (Module 7). Starting values; tuned in Module 14.

export const MOVEMENT_CONFIG = {
  /** Standing: hip drop below this fraction of leg length ... */
  standingMaxDrop: 0.05,
  /** ... and hip vertical speed below this (leg lengths per second) */
  standingMaxSpeed: 0.25,
  /** A rep counts once the hip drops this far (hysteresis "arm" level); smaller dips are bobs */
  repArmDrop: 0.15,
  /** Rep start/end level (hip back within this fraction of leg length of standing) */
  repEndDrop: 0.05,
  /**
   * A rep also ends once the hip is back up this fraction of the rep's depth. Handles a standing level that
   * shifts in the image (phone nudged, person moved): without it, several squats merge into one unfinished rep.
   */
  repEndRecovered: 0.8,
  /** Minimum standing run for the baseline (ms) */
  baselineMinMs: 500,
  /** Clips without a still start: shortest standing pause between two reps usable as the baseline (ms) */
  betweenRepsBaselineMinMs: 200,
  /** Baseline medians use at most the last this-many ms of the standing run */
  baselineMaxMs: 1500,
  /** Percentile of hip->ankle distance used as leg length (standing is the longest) */
  legLengthPercentile: 90,
  /** Landmarks below this visibility are treated as missing for clean-up */
  minVisibility: 0.5,
  /** Gaps up to this many frames are interpolated; longer gaps stay flagged */
  maxGapFrames: 3,
  /** Savitzky-Golay window (odd: 5, 7, 9, 11). 0 = no smoothing */
  smoothingWindow: 7,
  /** Full-analysis model: 'full' by default; 'heavy' for accuracy tests (npm run models -- heavy) */
  analysisModel: 'full' as 'lite' | 'full' | 'heavy',
  /** Analyse only the rep window found in the live track, plus this padding (ms) */
  analysisPaddingMs: 1000,
};

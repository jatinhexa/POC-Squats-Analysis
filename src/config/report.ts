// Report settings (Modules 10-11). Key findings, placeholder score, "what stood out" rules and the
// PLACEHOLDER recommendations / exercises. All text here is editable without touching code.
import type { MeasurementId } from './measurement-spec';

export const REPORT_CONFIG = {
  title: 'Overhead squat',
  kicker: 'MOVEMENT INTELLIGENCE',
  company: 'HexaCoder Technologies',
  /** The 3 cards on the summary page (client question Q2). Default: the 3 measurements with bands. */
  keyFindings: ['kneeFlexion', 'trunkThighFlexion', 'ankleDorsiflexion'] as MeasurementId[],
  /** Order of every measurement in tables and detail cards */
  order: [
    'kneeFlexion', 'trunkThighFlexion', 'ankleDorsiflexion', 'torsoLean', 'squatDepth', 'armDrift', 'heelLift',
    'pelvisShift', 'kneeTracking', 'wristHeight',
  ] as MeasurementId[],
  score: {
    /** Placeholder: % of banded / pass-fail measurements that are within band or pass */
    note: 'Placeholder score: share of banded and pass/fail measurements within band or passed. Not validated.',
  },
  /** "Reading only" measurements are mentioned under "What stood out" above these values */
  notable: {
    pelvisShiftPct: 5,
    kneeInwardPct: 5,
    wristHeightPct: 5,
    armDriftDeg: 15,
    torsoLeanDeg: 45,
  },
  maxStandOut: 3,
  footer: [
    'Readings are 2D estimates from phone video and pose landmarks; they are being validated against manual Kinovea measurement.',
    'Score, bands, recommendations and exercises are placeholders for the POC and are for coach review.',
  ],
};

/** "What stood out" sentences and PLACEHOLDER recommendations / exercises per finding. */
export const FINDING_TEXT: Record<string, { standOut: string; recommendation: string; exercises: string[] }> = {
  'kneeFlexion:below': {
    standOut: 'Knee bend was below the reference band.',
    recommendation: 'Work on squat depth with your coach; check ankle and hip mobility.',
    exercises: ['Box squat', 'Goblet squat hold'],
  },
  'kneeFlexion:above': {
    standOut: 'Knee bend was above the reference band.',
    recommendation: 'Review depth control and knee comfort with your coach.',
    exercises: ['Tempo squat'],
  },
  'trunkThighFlexion:below': {
    standOut: 'The trunk and thigh closed less than the reference band.',
    recommendation: 'Review hip hinge and hip mobility with your coach.',
    exercises: ['Hip hinge drill', 'Deep squat hold'],
  },
  'trunkThighFlexion:above': {
    standOut: 'The trunk folded toward the thighs more than the reference band.',
    recommendation: 'Review trunk position and upper-back mobility with your coach.',
    exercises: ['Wall-facing squat', 'Thoracic extension drill'],
  },
  'ankleDorsiflexion:below': {
    standOut: 'Ankle bend was below the reference band.',
    recommendation: 'Check ankle mobility with your coach.',
    exercises: ['Ankle mobility drill', 'Heel-elevated squat'],
  },
  'ankleDorsiflexion:above': {
    standOut: 'Ankle bend was above the reference band.',
    recommendation: 'Review knee travel and foot position with your coach.',
    exercises: ['Tempo squat'],
  },
  'squatDepth:fail': {
    standOut: 'The hips stayed above the knees at the bottom.',
    recommendation: 'Work toward a squat with the thighs below horizontal.',
    exercises: ['Box squat'],
  },
  'heelLift:fail': {
    standOut: 'A heel came off the floor during the rep.',
    recommendation: 'Check ankle mobility and weight distribution with your coach.',
    exercises: ['Ankle mobility drill', 'Heel-elevated squat'],
  },
  'pelvisShift:notable': {
    standOut: 'The pelvis moved to the {direction} during the rep.',
    recommendation: 'Review the sideways shift with your coach and record a repeat with the same setup.',
    exercises: ['Split squat', 'Single-leg glute bridge'],
  },
  'kneeTracking:notable': {
    standOut: 'The {sideLower} knee moved inward at the bottom of the squat.',
    recommendation: 'Review knee alignment with your coach.',
    exercises: ['Banded squat', 'Lateral band walk'],
  },
  'wristHeight:notable': {
    standOut: 'The {sideLower} wrist was higher than the {otherSide} at the bottom.',
    recommendation: 'Review overhead arm position and shoulder mobility with your coach.',
    exercises: ['Wall slide', 'Overhead reach hold'],
  },
  'armDrift:notable': {
    standOut: 'The arms drifted forward during the squat.',
    recommendation: 'Review overhead arm position and upper-back mobility with your coach.',
    exercises: ['Wall slide', 'Thoracic extension drill'],
  },
  'torsoLean:notable': {
    standOut: 'The torso leaned well forward at the bottom.',
    recommendation: 'Review trunk position with your coach.',
    exercises: ['Goblet squat hold'],
  },
  none: {
    standOut: 'All banded and pass/fail measurements were within range.',
    recommendation: 'Keep the current routine and repeat the assessment with the same setup to track change.',
    exercises: ['Overhead squat practice'],
  },
};

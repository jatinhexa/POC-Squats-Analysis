// Machine-readable copy of docs/measurement-spec.md. Modules 8-10 read this; keep the two in sync.
import type { View } from '../types/pose';
import type { Joint } from '../pose/landmark-ids';

export type MeasurementId =
  | 'kneeFlexion'
  | 'trunkThighFlexion'
  | 'ankleDorsiflexion'
  | 'torsoLean'
  | 'squatDepth'
  | 'armDrift'
  | 'heelLift'
  | 'pelvisShift'
  | 'kneeTracking'
  | 'wristHeight';

/** Which frame the reading is taken on. */
export type FrameRule = 'peak' | 'bottom' | 'maxChangeFromBaseline' | 'firstSustainedEvent';

export interface MeasurementDef {
  id: MeasurementId;
  n: number;
  view: View;
  name: string;
  /** Joints used (side view: on the measured side; front view: both sides) */
  joints: Joint[];
  frameRule: FrameRule;
  unit: 'deg' | 'percent' | 'event';
  howMeasured: string;
  reportedAs: string;
}

export const MEASUREMENTS: MeasurementDef[] = [
  { id: 'kneeFlexion', n: 1, view: 'side', name: 'Peak knee flexion', joints: ['hip', 'knee', 'ankle'], frameRule: 'peak', unit: 'deg',
    howMeasured: '180° minus the hip–knee–ankle angle', reportedAs: 'Highest flexion in the rep' },
  { id: 'trunkThighFlexion', n: 2, view: 'side', name: 'Peak trunk–thigh flexion', joints: ['shoulder', 'hip', 'knee'], frameRule: 'peak', unit: 'deg',
    howMeasured: 'Shoulder–hip–knee angle, 2D estimate of hip flexion', reportedAs: '180° minus the smallest angle in the rep' },
  { id: 'ankleDorsiflexion', n: 3, view: 'side', name: 'Ankle dorsiflexion excursion', joints: ['knee', 'ankle', 'heel', 'toe'], frameRule: 'peak', unit: 'deg',
    howMeasured: 'Angle between the shin and foot axes', reportedAs: 'How much the angle closes from standing to its smallest value' },
  { id: 'torsoLean', n: 4, view: 'side', name: 'Torso lean', joints: ['hip', 'shoulder'], frameRule: 'bottom', unit: 'deg',
    howMeasured: 'Hip-to-shoulder line against vertical', reportedAs: 'Angle at the bottom of the squat' },
  { id: 'squatDepth', n: 5, view: 'side', name: 'Squat depth', joints: ['hip', 'knee'], frameRule: 'bottom', unit: 'deg',
    howMeasured: 'Thigh line against horizontal', reportedAs: 'Angle at the bottom, above or below horizontal' },
  { id: 'armDrift', n: 6, view: 'side', name: 'Forward arm drift', joints: ['shoulder', 'wrist'], frameRule: 'maxChangeFromBaseline', unit: 'deg',
    howMeasured: 'Shoulder-to-wrist line against vertical', reportedAs: 'Greatest forward change from standing' },
  { id: 'heelLift', n: 7, view: 'side', name: 'Visible heel lift', joints: ['heel', 'toe'], frameRule: 'firstSustainedEvent', unit: 'event',
    howMeasured: 'Heel relative to the floor', reportedAs: 'Frame where it lifts, or "no lift visible"' },
  { id: 'pelvisShift', n: 8, view: 'front', name: 'Pelvis shift', joints: ['hip', 'ankle', 'heel', 'toe'], frameRule: 'maxChangeFromBaseline', unit: 'percent',
    howMeasured: 'Sideways movement of the midpoint between both hips', reportedAs: 'Direction, and largest change as % of starting stance width' },
  { id: 'kneeTracking', n: 9, view: 'front', name: 'Knee tracking', joints: ['knee', 'ankle', 'heel', 'toe'], frameRule: 'bottom', unit: 'percent',
    howMeasured: "Each knee's inward or outward offset from its own foot centre", reportedAs: 'Left and right separately, % of starting stance width' },
  { id: 'wristHeight', n: 10, view: 'front', name: 'Wrist height', joints: ['wrist', 'shoulder'], frameRule: 'bottom', unit: 'percent',
    howMeasured: 'Height difference between the wrists', reportedAs: 'Which wrist is higher, % of starting shoulder width' },
];

/** Numbers used by the measurements (Module 8/9). Tuned in Module 14. */
export const MEASUREMENT_PARAMS = {
  /**
   * Heel lift: rise as a fraction of baseline foot length. MediaPipe's heel point slides up the back of a shoe as
   * the ankle bends; on a flat-footed squat (real clip, Dec 2026) that noise reached 12–17 % of foot length, so the
   * threshold sits above it (~5 cm on a 25 cm foot). Only clear lifts are detected.
   */
  heelLiftThreshold: 0.20,
  /** Heel lift must last at least this long */
  heelLiftMinMs: 200,
  /** Heel lift reference: median heel height over this many frames up to the rep's descent start (cancels camera drift) */
  heelLiftRefFrames: 5,
  /**
   * Forward arm drift only looks at frames where the hip is at least this far down (fraction of leg length),
   * i.e. while squatting. Lowering the arms before or after the rep must not count as drift.
   */
  armDriftMinHipDrop: 0.15,
  /** A landmark below this visibility makes a reading low confidence */
  lowConfidenceVisibility: 0.5,
};

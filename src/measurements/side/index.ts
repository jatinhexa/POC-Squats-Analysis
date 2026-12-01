// Module 8: the 7 side-view measurements.
import type { Reading } from '../../types/measurement';
import type { MeasureContext } from '../common';
import { kneeFlexion } from './knee-flexion';
import { trunkThighFlexion } from './trunk-thigh';
import { ankleDorsiflexion } from './ankle-dorsiflexion';
import { torsoLean } from './torso-lean';
import { squatDepth } from './squat-depth';
import { armDrift } from './arm-drift';
import { heelLift } from './heel-lift';

export function measureSide(ctx: MeasureContext): Reading[] {
  return [kneeFlexion, trunkThighFlexion, ankleDorsiflexion, torsoLean, squatDepth, armDrift, heelLift].map((f) => f(ctx));
}

export { kneeFlexion, trunkThighFlexion, ankleDorsiflexion, torsoLean, squatDepth, armDrift, heelLift };

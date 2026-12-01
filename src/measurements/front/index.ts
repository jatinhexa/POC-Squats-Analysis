// Module 9: the 3 front-view measurements.
import type { Reading } from '../../types/measurement';
import type { MeasureContext } from '../common';
import { pelvisShift } from './pelvis-shift';
import { kneeTracking } from './knee-tracking';
import { wristHeight } from './wrist-height';

export function measureFront(ctx: MeasureContext): Reading[] {
  return [pelvisShift, kneeTracking, wristHeight].map((f) => f(ctx));
}

export { pelvisShift, kneeTracking, wristHeight };

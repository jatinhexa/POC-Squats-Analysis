// 2. Peak trunk–thigh flexion: 180° − smallest shoulder–hip–knee angle in the rep (2D estimate of hip flexion).
import { angle3 } from '../../geometry/angles';
import { SIDE_LM } from '../../pose/landmark-ids';
import type { Reading } from '../../types/measurement';
import { argMax, notMeasured, reading, repRange, round, type MeasureContext } from '../common';

export function trunkThighFlexion(ctx: MeasureContext): Reading {
  const s = SIDE_LM[ctx.movement.side ?? 'right'];
  const frames = repRange(ctx);
  if (!frames.length) return notMeasured('trunkThighFlexion', 'No squat found in the side view');
  const flex = (i: number) => {
    const l = ctx.track.frames[i].landmarks!;
    return 180 - angle3(l[s.shoulder], l[s.hip], l[s.knee]);
  };
  const peak = argMax(frames, flex)!;
  const l = ctx.track.frames[peak.idx].landmarks!;
  return reading(ctx, 'trunkThighFlexion', peak.idx, peak.value, `${round(peak.value)}°`, {
    usedLandmarks: [s.shoulder, s.hip, s.knee],
    extra: { insideAngle: 180 - peak.value },
    overlay: [
      { type: 'segment', a: l[s.shoulder], b: l[s.hip], color: 'angle' },
      { type: 'segment', a: l[s.hip], b: l[s.knee], color: 'angle' },
      { type: 'arc', center: l[s.hip], from: l[s.shoulder], to: l[s.knee], color: 'angle' },
      { type: 'label', p: l[s.hip], text: `${round(peak.value)}°`, color: 'angle' },
    ],
  });
}

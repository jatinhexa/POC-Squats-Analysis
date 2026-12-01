// 1. Peak knee flexion: 180° − hip–knee–ankle angle, highest in the rep (measured side).
import { angle3 } from '../../geometry/angles';
import { SIDE_LM } from '../../pose/landmark-ids';
import type { Reading } from '../../types/measurement';
import { argMax, notMeasured, reading, repRange, round, type MeasureContext } from '../common';

export function kneeFlexion(ctx: MeasureContext): Reading {
  const s = SIDE_LM[ctx.movement.side ?? 'right'];
  const frames = repRange(ctx);
  if (!frames.length) return notMeasured('kneeFlexion', 'No squat found in the side view');
  const flex = (i: number) => {
    const l = ctx.track.frames[i].landmarks!;
    return 180 - angle3(l[s.hip], l[s.knee], l[s.ankle]);
  };
  const peak = argMax(frames, flex)!;
  const l = ctx.track.frames[peak.idx].landmarks!;
  return reading(ctx, 'kneeFlexion', peak.idx, peak.value, `${round(peak.value)}°`, {
    usedLandmarks: [s.hip, s.knee, s.ankle],
    extra: { insideAngle: 180 - peak.value },
    overlay: [
      { type: 'segment', a: l[s.hip], b: l[s.knee], color: 'angle' },
      { type: 'segment', a: l[s.knee], b: l[s.ankle], color: 'angle' },
      { type: 'arc', center: l[s.knee], from: l[s.hip], to: l[s.ankle], color: 'angle' },
      { type: 'label', p: l[s.knee], text: `${round(peak.value)}°`, color: 'angle' },
    ],
  });
}

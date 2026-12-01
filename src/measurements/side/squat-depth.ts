// 5. Squat depth: thigh line against horizontal at the bottom frame. Below horizontal when the hip is lower
// than the knee (larger image y). Value: positive = below horizontal.
import { angleFromHorizontal, dist } from '../../geometry/angles';
import { SIDE_LM } from '../../pose/landmark-ids';
import type { Reading } from '../../types/measurement';
import { notMeasured, reading, round, type MeasureContext } from '../common';

export function squatDepth(ctx: MeasureContext): Reading {
  const s = SIDE_LM[ctx.movement.side ?? 'right'];
  const idx = ctx.movement.bottomIdx;
  if (idx === null || !ctx.track.frames[idx].landmarks) return notMeasured('squatDepth', 'No squat bottom found in the side view');
  const l = ctx.track.frames[idx].landmarks!;
  // From the knee to the hip: positive when the hip is lower than the knee.
  const below = angleFromHorizontal(l[s.knee], l[s.hip]);
  const r = round(Math.abs(below));
  const display = r === 0 ? 'At horizontal' : `${r}° ${below > 0 ? 'below' : 'above'} horizontal`;
  const len = dist(l[s.knee], l[s.hip]);
  const dir = Math.sign(l[s.hip].x - l[s.knee].x) || -1;
  const horiz = { x: l[s.knee].x + dir * len, y: l[s.knee].y };
  return reading(ctx, 'squatDepth', idx, below, display, {
    usedLandmarks: [s.hip, s.knee],
    extra: { belowHorizontal: below > 0 ? 'yes' : 'no' },
    overlay: [
      { type: 'segment', a: l[s.knee], b: horiz, color: 'ref', dashed: true },
      { type: 'segment', a: l[s.knee], b: l[s.hip], color: 'angle' },
      { type: 'arc', center: l[s.knee], from: horiz, to: l[s.hip], color: 'angle' },
      { type: 'label', p: { x: (l[s.knee].x + l[s.hip].x) / 2, y: (l[s.knee].y + l[s.hip].y) / 2 }, text: display, color: 'angle' },
    ],
  });
}

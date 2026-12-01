// 4. Torso lean: hip→shoulder line against vertical at the bottom frame, positive = forward.
import { angleFromVertical, dist, towardFacing } from '../../geometry/angles';
import { SIDE_LM } from '../../pose/landmark-ids';
import type { Reading } from '../../types/measurement';
import { notMeasured, reading, round, type MeasureContext } from '../common';

export function torsoLean(ctx: MeasureContext): Reading {
  const s = SIDE_LM[ctx.movement.side ?? 'right'];
  const idx = ctx.movement.bottomIdx;
  if (idx === null || !ctx.track.frames[idx].landmarks) return notMeasured('torsoLean', 'No squat bottom found in the side view');
  const l = ctx.track.frames[idx].landmarks!;
  const lean = towardFacing(angleFromVertical(l[s.hip], l[s.shoulder]), ctx.movement.facing ?? 'right');
  const len = dist(l[s.hip], l[s.shoulder]);
  const up = { x: l[s.hip].x, y: l[s.hip].y - len };
  const display = lean >= 0 ? `${round(lean)}°` : `${round(-lean)}° backward`;
  return reading(ctx, 'torsoLean', idx, lean, display, {
    usedLandmarks: [s.hip, s.shoulder],
    overlay: [
      { type: 'segment', a: l[s.hip], b: up, color: 'ref', dashed: true },
      { type: 'segment', a: l[s.hip], b: l[s.shoulder], color: 'angle' },
      { type: 'arc', center: l[s.hip], from: up, to: l[s.shoulder], color: 'angle' },
      { type: 'label', p: { x: (l[s.hip].x + l[s.shoulder].x) / 2, y: (l[s.hip].y + l[s.shoulder].y) / 2 }, text: `${round(lean)}°`, color: 'angle' },
    ],
  });
}

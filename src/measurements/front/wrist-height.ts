// 10. Wrist height: at the bottom, height difference between the wrists as % of starting shoulder width.
// Value: positive = participant's LEFT wrist higher (smaller image y).
import { LM } from '../../pose/landmark-ids';
import type { Reading } from '../../types/measurement';
import { notMeasured, reading, round, type MeasureContext } from '../common';

export function wristHeight(ctx: MeasureContext): Reading {
  const idx = ctx.movement.bottomIdx;
  const sw = ctx.movement.baseline?.values.shoulderWidth;
  if (idx === null || !ctx.track.frames[idx].landmarks || !sw) return notMeasured('wristHeight', 'No squat bottom or standing start found in the front view');
  const l = ctx.track.frames[idx].landmarks!;
  const lw = l[LM.LEFT_WRIST];
  const rw = l[LM.RIGHT_WRIST];
  const pct = ((rw.y - lw.y) / sw) * 100; // > 0: left is higher
  const r = round(Math.abs(pct));
  const higher = pct >= 0 ? 'left' : 'right';
  const display = r === 0 ? 'Level' : `${higher === 'left' ? 'Left' : 'Right'} higher by ${r}% of shoulder width`;
  const top = Math.min(lw.y, rw.y);
  const lower = lw.y > rw.y ? lw : rw;
  return reading(ctx, 'wristHeight', idx, pct, display, {
    usedLandmarks: [LM.LEFT_WRIST, LM.RIGHT_WRIST],
    needsBaseline: true,
    extra: { higher: r === 0 ? 'level' : higher, differencePx: Math.abs(rw.y - lw.y), shoulderWidthPx: sw },
    overlay: [
      { type: 'segment', a: { x: Math.min(lw.x, rw.x) - sw * 0.2, y: top }, b: { x: Math.max(lw.x, rw.x) + sw * 0.2, y: top }, color: 'ref', dashed: true },
      { type: 'segment', a: { x: lower.x, y: top }, b: lower, color: 'offset' },
      { type: 'point', p: lw, color: 'offset' },
      { type: 'point', p: rw, color: 'offset' },
      { type: 'label', p: { x: (lw.x + rw.x) / 2, y: top - sw * 0.15 }, text: r === 0 ? 'Level' : `${higher === 'left' ? 'L' : 'R'} +${r}%`, color: 'offset' },
    ],
  });
}

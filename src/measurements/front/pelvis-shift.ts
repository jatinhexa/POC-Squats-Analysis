// 8. Pelvis shift: sideways movement of the hip midpoint from standing, largest change in the rep,
// as % of starting stance width, with the direction in the PARTICIPANT's terms.
import { LM } from '../../pose/landmark-ids';
import type { Reading } from '../../types/measurement';
import { hipMid } from '../../movement/signals';
import { argMax, baselineLandmarks, notMeasured, reading, repRange, round, type MeasureContext } from '../common';

export function pelvisShift(ctx: MeasureContext): Reading {
  const frames = repRange(ctx);
  const base = baselineLandmarks(ctx);
  const stance = ctx.movement.baseline?.values.stanceWidth;
  if (!frames.length || !base || !stance) return notMeasured('pelvisShift', 'No squat or standing start found in the front view');
  const baseX = hipMid(base.l).x;
  // Image direction of the participant's LEFT (robust to mirroring): from right hip toward left hip.
  const leftSign = Math.sign(base.l[LM.LEFT_HIP].x - base.l[LM.RIGHT_HIP].x) || -1;
  const shift = (i: number) => hipMid(ctx.track.frames[i].landmarks!).x - baseX;
  let peak = argMax(frames, (i) => Math.abs(shift(i)))!;
  // No meaningful shift: show the bottom of the squat rather than an arbitrary near-standing frame.
  if ((Math.abs(shift(peak.idx)) / stance) * 100 < 0.5 && ctx.movement.bottomIdx !== null) peak = { idx: ctx.movement.bottomIdx, value: 0 };
  const dx = shift(peak.idx);
  const pct = (Math.abs(dx) / stance) * 100;
  const direction = Math.sign(dx) === leftSign ? 'left' : 'right';
  const l = ctx.track.frames[peak.idx].landmarks!;
  const hm = hipMid(l);
  const r = round(pct);
  const Dir = direction === 'left' ? 'Left' : 'Right';
  return reading(ctx, 'pelvisShift', peak.idx, pct, r === 0 ? 'No visible shift' : `${Dir}, ${r}% of stance width`, {
    usedLandmarks: [LM.LEFT_HIP, LM.RIGHT_HIP],
    needsBaseline: true,
    baselineFrameIdx: base.idx,
    extra: { direction, shiftPx: dx, stanceWidthPx: stance },
    notes: ['Largest change from standing'],
    overlay: [
      { type: 'segment', a: { x: baseX, y: hm.y - stance * 0.6 }, b: { x: baseX, y: hm.y + stance * 0.6 }, color: 'ref', dashed: true },
      { type: 'segment', a: l[LM.LEFT_HIP], b: l[LM.RIGHT_HIP], color: 'offset' },
      { type: 'segment', a: { x: baseX, y: hm.y }, b: hm, color: 'offset' },
      { type: 'point', p: hm, color: 'offset' },
      { type: 'label', p: { x: hm.x, y: hm.y - stance * 0.35 }, text: r === 0 ? 'No shift' : `${r}% ${direction}`, color: 'offset' },
    ],
  });
}

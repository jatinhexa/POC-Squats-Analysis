// 9. Knee tracking: at the bottom, each knee's sideways offset from its own foot centre, as % of starting
// stance width. Positive = inward (toward the body midline).
import { LM } from '../../pose/landmark-ids';
import type { Landmark } from '../../types/pose';
import type { Reading, Shape } from '../../types/measurement';
import { footCentre } from '../../movement/signals';
import { notMeasured, reading, round, type MeasureContext } from '../common';

export function kneeOffsets(l: Landmark[], stance: number): { left: number; right: number } {
  const fl = footCentre(l, 'left');
  const fr = footCentre(l, 'right');
  // Inward for the left knee = toward the right foot, and vice versa.
  const inL = Math.sign(fr.x - fl.x) || 1;
  const inR = -inL;
  return {
    left: (((l[LM.LEFT_KNEE].x - fl.x) * inL) / stance) * 100,
    right: (((l[LM.RIGHT_KNEE].x - fr.x) * inR) / stance) * 100,
  };
}

const word = (v: number) => (round(v) === 0 ? 'aligned' : v > 0 ? `${round(Math.abs(v))}% inward` : `${round(Math.abs(v))}% outward`);

export function kneeTracking(ctx: MeasureContext): Reading {
  const idx = ctx.movement.bottomIdx;
  const stance = ctx.movement.baseline?.values.stanceWidth;
  if (idx === null || !ctx.track.frames[idx].landmarks || !stance) return notMeasured('kneeTracking', 'No squat bottom or standing start found in the front view');
  const l = ctx.track.frames[idx].landmarks!;
  const o = kneeOffsets(l, stance);
  const overlay: Shape[] = [];
  const midX = (l[LM.LEFT_KNEE].x + l[LM.RIGHT_KNEE].x) / 2;
  for (const side of ['left', 'right'] as const) {
    const fc = footCentre(l, side);
    const knee = side === 'left' ? l[LM.LEFT_KNEE] : l[LM.RIGHT_KNEE];
    const outside: 'start' | 'end' = knee.x < midX ? 'end' : 'start'; // labels on the outer side of each knee
    overlay.push(
      { type: 'segment', a: { x: fc.x, y: fc.y }, b: { x: fc.x, y: knee.y - stance * 0.25 }, color: 'ref', dashed: true },
      { type: 'segment', a: { x: fc.x, y: knee.y }, b: knee, color: 'offset' },
      { type: 'point', p: knee, color: 'offset' },
      { type: 'point', p: fc, color: 'offset' },
      { type: 'label', p: { x: knee.x, y: knee.y - stance * 0.3 }, text: `${side === 'left' ? 'L' : 'R'} ${word(side === 'left' ? o.left : o.right)}`, color: 'offset', anchor: outside },
    );
  }
  // Primary value: the larger inward offset (for sorting / CSV); both sides are in extra.
  return reading(ctx, 'kneeTracking', idx, Math.max(o.left, o.right), `Left ${word(o.left)}, right ${word(o.right)}`, {
    usedLandmarks: [LM.LEFT_KNEE, LM.RIGHT_KNEE, LM.LEFT_ANKLE, LM.RIGHT_ANKLE, LM.LEFT_HEEL, LM.RIGHT_HEEL, LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX],
    needsBaseline: true,
    extra: { leftInwardPct: o.left, rightInwardPct: o.right },
    notes: ['Positive = inward (toward the midline)'],
    overlay,
  });
}

// 3. Ankle dorsiflexion excursion: the shin (ankle→knee) to foot angle closes as the knee travels forward.
// The foot line is the STANDING foot (heel→toe at baseline): MediaPipe's heel point slides up the back of the
// shoe as the ankle bends, which tilts a live heel→toe line and under-reads the excursion by ~5–6°.
// Result = standing angle − smallest angle in the rep.
import { angleBetween } from '../../geometry/angles';
import { SIDE_LM } from '../../pose/landmark-ids';
import type { Landmark, Point } from '../../types/pose';
import type { Reading } from '../../types/measurement';
import { argMax, baselineLandmarks, notMeasured, reading, repRange, round, type MeasureContext } from '../common';

/** Heel→toe vector of a pose. */
export function footVector(l: Landmark[], side: 'left' | 'right'): Point {
  const s = SIDE_LM[side];
  return { x: l[s.toe].x - l[s.heel].x, y: l[s.toe].y - l[s.heel].y };
}

/** Angle between the shin (ankle→knee) and a foot vector (default: this pose's own heel→toe). */
export function shinFootAngle(l: Landmark[], side: 'left' | 'right', foot: Point = footVector(l, side)): number {
  const s = SIDE_LM[side];
  const shin = { x: l[s.knee].x - l[s.ankle].x, y: l[s.knee].y - l[s.ankle].y };
  return angleBetween(shin, foot);
}

export function ankleDorsiflexion(ctx: MeasureContext): Reading {
  const side = ctx.movement.side ?? 'right';
  const s = SIDE_LM[side];
  const frames = repRange(ctx);
  const base = baselineLandmarks(ctx);
  if (!frames.length || !base) return notMeasured('ankleDorsiflexion', 'No squat found in the side view');
  const foot = footVector(base.l, side);
  const standing = shinFootAngle(base.l, side, foot);
  const peak = argMax(frames, (i) => standing - shinFootAngle(ctx.track.frames[i].landmarks!, side, foot))!;
  const l = ctx.track.frames[peak.idx].landmarks!;
  const footDir = { x: l[s.ankle].x + foot.x, y: l[s.ankle].y + foot.y };
  const footEnd = { x: l[s.heel].x + foot.x, y: l[s.heel].y + foot.y };
  return reading(ctx, 'ankleDorsiflexion', peak.idx, peak.value, `${round(peak.value)}°`, {
    usedLandmarks: [s.knee, s.ankle, s.heel, s.toe],
    needsBaseline: true,
    baselineFrameIdx: base.idx,
    extra: { standingAngle: standing, smallestAngle: standing - peak.value },
    notes: ['Change from standing'],
    overlay: [
      { type: 'segment', a: l[s.ankle], b: l[s.knee], color: 'angle' },
      { type: 'segment', a: l[s.heel], b: footEnd, color: 'angle' },
      { type: 'arc', center: l[s.ankle], from: l[s.knee], to: footDir, color: 'angle' },
      { type: 'label', p: l[s.ankle], text: `${round(peak.value)}°`, color: 'angle' },
    ],
  });
}

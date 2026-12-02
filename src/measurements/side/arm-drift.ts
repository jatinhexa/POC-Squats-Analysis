// 6. Forward arm drift: shoulder→wrist line against vertical; greatest forward change from standing.
// Only frames while squatting (hip down at least armDriftMinHipDrop) count, so lowering the arms before or
// after the rep is never reported as drift.
import { angleFromVertical, dist, towardFacing } from '../../geometry/angles';
import { SIDE_LM } from '../../pose/landmark-ids';
import { MEASUREMENT_PARAMS } from '../../config/measurement-spec';
import type { Landmark } from '../../types/pose';
import type { Reading } from '../../types/measurement';
import { argMax, baselineLandmarks, notMeasured, reading, repRange, round, type MeasureContext } from '../common';

export function armAngle(l: Landmark[], side: 'left' | 'right', facing: 'left' | 'right'): number {
  const s = SIDE_LM[side];
  return towardFacing(angleFromVertical(l[s.shoulder], l[s.wrist]), facing);
}

export function armDrift(ctx: MeasureContext, p = MEASUREMENT_PARAMS): Reading {
  const side = ctx.movement.side ?? 'right';
  const facing = ctx.movement.facing ?? 'right';
  const s = SIDE_LM[side];
  const rep = repRange(ctx);
  const squatting = rep.filter((i) => ctx.movement.hipDrop[i] >= p.armDriftMinHipDrop);
  const frames = squatting.length ? squatting : rep;
  const base = baselineLandmarks(ctx);
  if (!frames.length || !base) return notMeasured('armDrift', 'No squat found in the side view');
  const standing = armAngle(base.l, side, facing);
  const peak = argMax(frames, (i) => armAngle(ctx.track.frames[i].landmarks!, side, facing) - standing)!;
  const l = ctx.track.frames[peak.idx].landmarks!;
  // Standing arm direction drawn from the current shoulder, for comparison.
  const len = dist(l[s.shoulder], l[s.wrist]);
  const rad = (standing * Math.PI) / 180;
  const sign = facing === 'right' ? 1 : -1;
  const standDir = { x: l[s.shoulder].x + sign * Math.sin(rad) * len, y: l[s.shoulder].y - Math.cos(rad) * len };
  const value = Math.max(0, peak.value);
  return reading(ctx, 'armDrift', peak.idx, value, value < 0.5 ? 'No forward drift' : `${round(value)}°`, {
    usedLandmarks: [s.shoulder, s.wrist],
    needsBaseline: true,
    baselineFrameIdx: base.idx,
    extra: { standingArmAngle: standing, peakArmAngle: standing + peak.value },
    notes: ['Change from standing'],
    overlay: [
      { type: 'segment', a: l[s.shoulder], b: standDir, color: 'ref', dashed: true },
      { type: 'segment', a: l[s.shoulder], b: l[s.wrist], color: 'angle' },
      { type: 'arc', center: l[s.shoulder], from: standDir, to: l[s.wrist], color: 'angle' },
      { type: 'label', p: l[s.wrist], text: `${round(value)}°`, color: 'angle' },
    ],
  });
}

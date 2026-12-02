// 7. Visible heel lift: heel rise above its height at the start of the rep (still standing, just before the
// descent), as a fraction of standing foot length. Using the rep's own start rather than the clip baseline cancels
// slow camera drift. A lift counts when it is above the threshold for a minimum time (jitter rejection).
// Reports the first frame.
import { dist } from '../../geometry/angles';
import { SIDE_LM } from '../../pose/landmark-ids';
import { MEASUREMENT_PARAMS } from '../../config/measurement-spec';
import type { Reading } from '../../types/measurement';
import { argMax, baselineLandmarks, notMeasured, reading, repRange, type MeasureContext } from '../common';

export function heelLift(ctx: MeasureContext, p = MEASUREMENT_PARAMS): Reading {
  const s = SIDE_LM[ctx.movement.side ?? 'right'];
  const frames = repRange(ctx);
  const base = baselineLandmarks(ctx);
  if (!frames.length || !base) return notMeasured('heelLift', 'No squat found in the side view');
  const footLen = dist(base.l[s.heel], base.l[s.toe]);
  const startPos = frames.indexOf(ctx.movement.rep!.startIdx);
  const refYs = frames
    .slice(Math.max(0, startPos - p.heelLiftRefFrames + 1), Math.max(1, startPos + 1))
    .map((i) => ctx.track.frames[i].landmarks![s.heel].y)
    .sort((a, b) => a - b);
  const heelY = refYs[Math.floor(refYs.length / 2)];
  const rise = (i: number) => (heelY - ctx.track.frames[i].landmarks![s.heel].y) / footLen;

  // First run of frames above the threshold lasting at least minMs.
  let eventIdx: number | null = null;
  let runStart: number | null = null;
  for (const i of frames) {
    if (rise(i) >= p.heelLiftThreshold) {
      runStart ??= i;
      if (ctx.track.frames[i].tMs - ctx.track.frames[runStart].tMs >= p.heelLiftMinMs) {
        eventIdx = runStart;
        break;
      }
    } else runStart = null;
  }
  const maxRise = argMax(frames, rise)!;
  const lifted = eventIdx !== null;
  const idx = eventIdx ?? ctx.movement.bottomIdx ?? maxRise.idx;
  const l = ctx.track.frames[idx].landmarks!;
  const floor = { x: l[s.heel].x, y: heelY };
  const display = lifted ? 'Lift visible' : 'No lift visible';
  return reading(ctx, 'heelLift', idx, lifted ? 1 : 0, display, {
    usedLandmarks: [s.heel, s.toe],
    needsBaseline: true,
    baselineFrameIdx: base.idx,
    extra: { maxRisePctFootLength: Math.round(maxRise.value * 1000) / 10, lifted: lifted ? 'yes' : 'no' },
    notes: lifted ? [] : ['Frame shown is the bottom of the squat'],
    overlay: [
      { type: 'segment', a: { x: l[s.heel].x - footLen * 0.6, y: heelY }, b: { x: l[s.toe].x + footLen * 0.3, y: heelY }, color: 'ref', dashed: true },
      { type: 'segment', a: floor, b: l[s.heel], color: 'offset' },
      { type: 'point', p: l[s.heel], color: 'offset' },
      { type: 'label', p: { x: l[s.heel].x, y: heelY + footLen * 0.25 }, text: display, color: 'offset' },
    ],
  });
}

import { describe, expect, it } from 'vitest';
import type { PoseTrack } from '../../src/types/pose';
import { cleanTrack } from '../../src/pose/clean-track';
import { analyzeMovement } from '../../src/movement/analyze-movement';
import { LM } from '../../src/pose/landmark-ids';
import { angle3, angleFromVertical } from '../../src/geometry/angles';
import type { MeasureContext } from '../../src/measurements/common';
import {
  ankleDorsiflexion, armDrift, heelLift, kneeFlexion, measureSide, squatDepth, torsoLean, trunkThighFlexion,
} from '../../src/measurements/side';
import { footVector, shinFootAngle } from '../../src/measurements/side/ankle-dorsiflexion';
import { kneeTracking, measureFront, pelvisShift, wristHeight } from '../../src/measurements/front';
import { evaluateReading } from '../../src/results/evaluate';
import { combineReport, measureAll } from '../../src/results/combine';
import { lerpPose, squat, synthTrack } from '../fixtures/synthetic';

function ctxOf(track: PoseTrack): MeasureContext {
  const { clean, longGapCount } = cleanTrack(track);
  return { track: clean, movement: analyzeMovement(clean, { longGapCount }), fps: 30 };
}

/** Moves a landmark by (dx, dy) on frames where `when(frameIndex)` is true. */
function shift(track: PoseTrack, k: number, dx: number, dy: number, when: (f: number) => boolean): PoseTrack {
  track.frames.forEach((f, i) => {
    if (when(i) && f.landmarks) {
      f.landmarks[k].x += dx;
      f.landmarks[k].y += dy;
    }
  });
  return track;
}

const sideStand = lerpPose('side', 0);
const sideBottom = lerpPose('side', 1);
const R = { hip: LM.RIGHT_HIP, knee: LM.RIGHT_KNEE, ankle: LM.RIGHT_ANKLE, shoulder: LM.RIGHT_SHOULDER, wrist: LM.RIGHT_WRIST };

describe('Module 8: side-view measurements', () => {
  const ctx = ctxOf(synthTrack({ view: 'side', segments: squat() }));

  it('uses the near (right) side, facing right', () => {
    expect(ctx.movement.side).toBe('right');
    expect(ctx.movement.facing).toBe('right');
  });

  it('1 peak knee flexion = 180 - hip-knee-ankle at the deepest frame', () => {
    const r = kneeFlexion(ctx);
    const expected = 180 - angle3(sideBottom[R.hip], sideBottom[R.knee], sideBottom[R.ankle]);
    expect(r.value!).toBeCloseTo(expected, 0);
    expect(r.display).toBe(`${Math.round(r.value!)}°`);
    expect(Math.abs(r.frameIdx! - ctx.movement.bottomIdx!)).toBeLessThanOrEqual(2);
    expect(r.tMs).toBeGreaterThan(2000);
    expect(r.frameNo).toBe(Math.round((r.tMs! / 1000) * 30));
    expect(r.confidence).toBe('ok');
    expect(r.overlay.some((s) => s.type === 'arc')).toBe(true);
  });

  it('2 peak trunk-thigh flexion = 180 - smallest shoulder-hip-knee', () => {
    const expected = 180 - angle3(sideBottom[R.shoulder], sideBottom[R.hip], sideBottom[R.knee]);
    expect(trunkThighFlexion(ctx).value!).toBeCloseTo(expected, 0);
  });

  it('3 ankle dorsiflexion excursion = standing shin-foot angle - smallest (against the standing foot line)', () => {
    const foot = footVector(sideStand, 'right');
    const expected = shinFootAngle(sideStand, 'right', foot) - shinFootAngle(sideBottom, 'right', foot);
    expect(expected).toBeGreaterThan(5);
    const r = ankleDorsiflexion(ctx);
    expect(r.value!).toBeCloseTo(expected, 0);
    expect(r.baselineFrameIdx).toBeDefined();
  });

  it('4 torso lean at the bottom, forward positive', () => {
    const expected = angleFromVertical(sideBottom[R.hip], sideBottom[R.shoulder]);
    const r = torsoLean(ctx);
    expect(r.value!).toBeCloseTo(expected, 0);
    expect(r.value!).toBeGreaterThan(0);
    expect(r.frameIdx).toBe(ctx.movement.bottomIdx);
  });

  it('5 squat depth: hip lower than knee -> below horizontal, pass', () => {
    const r = squatDepth(ctx);
    expect(r.value!).toBeGreaterThan(0);
    expect(r.display).toMatch(/below horizontal/);
    expect(evaluateReading(r).verdict).toBe('pass');
  });

  it('5 squat depth: shallow squat -> above horizontal, fail', () => {
    const r = squatDepth(ctxOf(synthTrack({ view: 'side', segments: squat({ depth: 0.6 }) })));
    expect(r.display).toMatch(/above horizontal/);
    expect(evaluateReading(r).verdict).toBe('fail');
  });

  it('6 forward arm drift = largest forward change of the shoulder-wrist line from standing', () => {
    const a0 = angleFromVertical(sideStand[R.shoulder], sideStand[R.wrist]);
    const a1 = angleFromVertical(sideBottom[R.shoulder], sideBottom[R.wrist]);
    expect(armDrift(ctx).value!).toBeCloseTo(a1 - a0, 0);
  });

  it('6 forward arm drift ignores arms lowered while standing (start/end of the rep)', () => {
    const c = ctxOf(synthTrack({ view: 'side', segments: squat() }));
    const expected = armDrift(c).value!;
    const rep = c.movement.rep!;
    // Arms hang down on the standing frames at the end of the rep window.
    for (let i = rep.bottomIdx; i <= rep.endIdx!; i++) {
      if (c.movement.hipDrop[i] >= 0.15) continue;
      const l = c.track.frames[i].landmarks!;
      l[R.wrist] = { ...l[R.wrist], x: l[R.shoulder].x, y: l[R.shoulder].y + 150 };
    }
    expect(armDrift(c).value!).toBeCloseTo(expected, 0);
  });

  it('7 heel lift: none in a flat-footed squat', () => {
    const r = heelLift(ctx);
    expect(r.value).toBe(0);
    expect(r.display).toBe('No lift visible');
    expect(evaluateReading(r).verdict).toBe('pass');
  });

  it('7 heel lift: a sustained rise is reported at its first frame', () => {
    const t = synthTrack({ view: 'side', segments: squat() });
    shift(t, LM.RIGHT_HEEL, 0, -30, (f) => f >= 60 && f <= 75); // 30 px on a 120 px foot = 25%
    const r = heelLift(ctxOf(t));
    expect(r.display).toBe('Lift visible');
    expect(r.frameIdx!).toBeGreaterThanOrEqual(57);
    expect(r.frameIdx!).toBeLessThanOrEqual(62);
    expect(evaluateReading(r).verdict).toBe('fail');
  });

  it('3 ankle: a heel point sliding up the shoe does not change the excursion', () => {
    const t = synthTrack({ view: 'side', segments: squat() });
    shift(t, LM.RIGHT_HEEL, 0, -12, (f) => f >= 45 && f <= 90); // heel point slides up 10% of foot length
    expect(ankleDorsiflexion(ctxOf(t)).value!).toBeCloseTo(ankleDorsiflexion(ctx).value!, 0);
  });

  it('7 heel lift: landmark noise below the threshold (12% of foot length, sustained) is ignored', () => {
    const t = synthTrack({ view: 'side', segments: squat() });
    shift(t, LM.RIGHT_HEEL, 0, -15, (f) => f >= 60 && f <= 75); // 15 px on a 120 px foot = 12.5%
    expect(heelLift(ctxOf(t)).display).toBe('No lift visible');
  });

  it('7 heel lift: a 1-frame blip is ignored', () => {
    const t = synthTrack({ view: 'side', segments: squat() });
    shift(t, LM.RIGHT_HEEL, 0, -30, (f) => f === 66);
    expect(heelLift(ctxOf(t)).display).toBe('No lift visible');
  });

  it('facing left mirrors the signs correctly', () => {
    const t = synthTrack({ view: 'side', segments: squat() });
    t.frames.forEach((f) => f.landmarks?.forEach((l) => (l.x = 1080 - l.x)));
    const c = ctxOf(t);
    expect(c.movement.facing).toBe('left');
    expect(torsoLean(c).value!).toBeCloseTo(torsoLean(ctx).value!, 0);
    expect(armDrift(c).value!).toBeCloseTo(armDrift(ctx).value!, 0);
    expect(squatDepth(c).value!).toBeCloseTo(squatDepth(ctx).value!, 0);
  });

  it('returns "not measured" readings when there is no squat', () => {
    const none = ctxOf(synthTrack({ view: 'side', segments: squat({ depth: 0.1 }) }));
    for (const r of measureSide(none)) {
      expect(r.value).toBeNull();
      expect(evaluateReading(r).verdict).toBe('not-measured');
    }
  });
});

describe('Module 9: front-view measurements', () => {
  it('8 pelvis shift toward the participant’s left, % of stance width', () => {
    const t = synthTrack({ view: 'front', segments: squat() });
    // Smooth sideways bump of up to 30 px (real movement is smooth; a 1-frame step makes the smoothing overshoot)
    t.frames.forEach((f, i) => {
      if (i < 40 || i > 90 || !f.landmarks) return;
      const dx = 30 * Math.sin((Math.PI * (i - 40)) / 50);
      f.landmarks[LM.LEFT_HIP].x += dx;
      f.landmarks[LM.RIGHT_HIP].x += dx;
    });
    const c = ctxOf(t);
    const stance = c.movement.baseline!.values.stanceWidth;
    const r = pelvisShift(c);
    expect(r.extra.direction).toBe('left'); // +x is toward LEFT_HIP in this (non-mirrored) image
    expect(r.value!).toBeCloseTo((30 / stance) * 100, 0);
    expect(r.display).toMatch(/^Left, \d+% of stance width$/);
    expect(evaluateReading(r).interpretation).toBe('Pelvis shifted to the left during the rep');
  });

  it('8 no shift', () => {
    expect(pelvisShift(ctxOf(synthTrack({ view: 'front', segments: squat() }))).display).toBe('No visible shift');
  });

  it('9 knee tracking: knees slightly outside the feet at the bottom, left and right separately', () => {
    const c = ctxOf(synthTrack({ view: 'front', segments: squat() }));
    const r = kneeTracking(c);
    expect(Number(r.extra.leftInwardPct)).toBeLessThan(0);
    expect(Number(r.extra.rightInwardPct)).toBeLessThan(0);
    expect(r.display).toMatch(/^Left \d+% outward, right \d+% outward$/);
  });

  it('9 knee tracking: left knee caving in', () => {
    const t = synthTrack({ view: 'front', segments: squat() });
    shift(t, LM.LEFT_KNEE, -60, 0, (f) => f >= 55 && f <= 80); // toward the right foot = inward
    const r = kneeTracking(ctxOf(t));
    expect(Number(r.extra.leftInwardPct)).toBeGreaterThan(10);
    expect(evaluateReading(r).interpretation).toBe('Left knee moved inward more than the right at the bottom of the squat');
  });

  it('10 wrist height: level, then left higher', () => {
    expect(wristHeight(ctxOf(synthTrack({ view: 'front', segments: squat() }))).display).toBe('Level');
    const t = synthTrack({ view: 'front', segments: squat() });
    shift(t, LM.LEFT_WRIST, 0, -35, (f) => f >= 50 && f <= 85);
    const r = wristHeight(ctxOf(t));
    expect(r.display).toBe('Left higher by 10% of shoulder width');
    expect(evaluateReading(r).interpretation).toBe('Left wrist was higher than the right at the bottom of the squat');
  });

  it('measureFront returns the 3 readings', () => {
    expect(measureFront(ctxOf(synthTrack({ view: 'front', segments: squat() }))).map((r) => r.id)).toEqual(['pelvisShift', 'kneeTracking', 'wristHeight']);
  });
});

describe('Module 10: evaluation and combined report', () => {
  const side = ctxOf(synthTrack({ view: 'side', segments: squat() }));
  const front = ctxOf(synthTrack({ view: 'front', segments: squat() }));

  it('bands give below / within / above with the brief wording', () => {
    const base = kneeFlexion(side);
    expect(evaluateReading({ ...base, value: 128 })).toMatchObject({ verdict: 'below', verdictLabel: 'Below band', reference: '134–150°' });
    expect(evaluateReading({ ...base, value: 140 }).verdict).toBe('within');
    expect(evaluateReading({ ...base, value: 160 }).verdict).toBe('above');
    expect(evaluateReading({ ...base, value: 128 }).interpretation).toBe('Below band: the knees bent less than the reference range');
  });

  it('reading-only interpretation uses the value', () => {
    const r = evaluateReading({ ...torsoLean(side), value: 34 });
    expect(r.interpretation).toBe('Torso leaned 34° forward from vertical at the bottom of the squat');
    expect(r.verdict).toBe('reading');
  });

  it('all 10 readings in report order, with a placeholder score and notes', () => {
    const readings = measureAll(side, front);
    expect(readings.map((r) => r.id)).toEqual([
      'kneeFlexion', 'trunkThighFlexion', 'ankleDorsiflexion', 'torsoLean', 'squatDepth', 'armDrift', 'heelLift',
      'pelvisShift', 'kneeTracking', 'wristHeight',
    ]);
    const rep = combineReport({ participantCode: 'P1', assessmentDate: 0, readings, views: {} });
    expect(rep.readings).toHaveLength(10);
    expect(rep.score.scored).toBe(5);
    expect(rep.score.value).toBe(Math.round((100 * rep.score.ok) / 5));
    expect(rep.standOut.length).toBeGreaterThan(0);
    expect(rep.standOut.length).toBeLessThanOrEqual(3);
    expect(rep.recommendations.length).toBeGreaterThan(0);
    expect(rep.keyFindings).toEqual(['kneeFlexion', 'trunkThighFlexion', 'ankleDorsiflexion']);
  });

  it('a missing front view gives "not measured" front readings', () => {
    const rep = combineReport({ participantCode: 'P1', assessmentDate: 0, readings: measureAll(side, null), views: {} });
    const front3 = rep.readings.filter((r) => r.view === 'front');
    expect(front3.every((r) => r.verdict === 'not-measured')).toBe(true);
    expect(rep.dataNotes.some((n) => n.startsWith('Pelvis shift: not measured'))).toBe(true);
  });
});

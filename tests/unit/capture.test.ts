import { describe, expect, it } from 'vitest';
import { CheckDebouncer, ReadyTracker, runFramingChecks, type FramingInput } from '../../src/capture/framing-checks';
import { AutoStopDetector } from '../../src/capture/auto-stop';
import { runQualityCheck } from '../../src/capture/quality-check';
import { LM } from '../../src/pose/landmark-ids';
import type { Landmark } from '../../src/types/pose';
import { lerpPose, squat, synthTrack, type Segment } from '../fixtures/synthetic';

function input(over: Partial<FramingInput> = {}, lms: Landmark[] = lerpPose('side', 0)): FramingInput {
  return {
    landmarks: lms, poseCount: 1, width: 1080, height: 1920, view: 'side',
    tilt: { rollDeg: 0.5, pitchDeg: 1 }, motionStd: 0.02,
    lighting: { mean: 120, person: 110, background: 125 },
    ...over,
  };
}
const status = (r: ReturnType<typeof runFramingChecks>, id: string) => r.checks.find((c) => c.id === id)!.status;

describe('framing checks', () => {
  it('a good side-view setup passes every blocking check', () => {
    const r = runFramingChecks(input());
    expect(r.checks.filter((c) => c.status !== 'pass')).toEqual([]);
    expect(r.allBlockingPass).toBe(true);
    expect(r.instruction).toBe('Ready to record');
  });

  it('a good front-view setup passes', () => {
    expect(runFramingChecks(input({ view: 'front' }, lerpPose('front', 0))).allBlockingPass).toBe(true);
  });

  it('no person / two people', () => {
    expect(runFramingChecks(input({ landmarks: null, poseCount: 0 })).allBlockingPass).toBe(false);
    const two = runFramingChecks(input({ poseCount: 2 }));
    expect(status(two, 'person')).toBe('fail');
    expect(two.instruction).toMatch(/Only the participant/);
  });

  it('arms down -> asks to raise arms', () => {
    const l = lerpPose('front', 0);
    l[LM.LEFT_WRIST].v = 0.1;
    l[LM.RIGHT_WRIST].v = 0.1;
    const r = runFramingChecks(input({ view: 'front' }, l));
    expect(status(r, 'visible')).toBe('fail');
    expect(r.instruction).toBe('Raise both arms straight overhead');
  });

  it('side view tolerates the hidden far side', () => {
    const l = lerpPose('side', 0);
    for (const k of [LM.LEFT_HEEL, LM.LEFT_ANKLE, LM.LEFT_KNEE]) l[k].v = 0.1;
    expect(status(runFramingChecks(input({}, l)), 'visible')).toBe('pass');
  });

  it('too far / too close / cut off', () => {
    const small = lerpPose('side', 0).map((p) => ({ ...p, x: 540 + (p.x - 540) * 0.6, y: 960 + (p.y - 960) * 0.6 }));
    expect(runFramingChecks(input({}, small)).instruction).toMatch(/Too far/);
    const big = lerpPose('side', 0).map((p) => ({ ...p, y: 960 + (p.y - 960) * 1.2 })); // body = 93% of frame
    expect(status(runFramingChecks(input({}, big)), 'size')).toBe('fail');
    const up = lerpPose('side', 0).map((p) => ({ ...p, y: p.y - 200 }));
    expect(runFramingChecks(input({}, up)).instruction).toMatch(/cut off at the top/);
  });

  it('off-centre', () => {
    const l = lerpPose('side', 0).map((p) => ({ ...p, x: p.x + 300 }));
    expect(status(runFramingChecks(input({}, l)), 'centre')).toBe('fail');
  });

  it('wrong view', () => {
    const r = runFramingChecks(input({ view: 'side' }, lerpPose('front', 0)));
    expect(status(r, 'view')).toBe('fail');
    expect(r.instruction).toMatch(/side-on/);
  });

  it('phone tilt and motion', () => {
    expect(status(runFramingChecks(input({ tilt: { rollDeg: 5, pitchDeg: 0 } })), 'level')).toBe('fail');
    expect(status(runFramingChecks(input({ tilt: { rollDeg: 0, pitchDeg: 9 } })), 'level')).toBe('fail');
    expect(status(runFramingChecks(input({ motionStd: 1 })), 'still')).toBe('fail');
  });

  it('missing sensors are advisory, not blocking', () => {
    const r = runFramingChecks(input({ tilt: null, motionStd: null }));
    expect(r.allBlockingPass).toBe(true);
    expect(r.checks.find((c) => c.id === 'level')!.blocking).toBe(false);
  });

  it('lighting is advisory', () => {
    const r = runFramingChecks(input({ lighting: { mean: 20, person: 20, background: 20 } }));
    expect(status(r, 'light')).toBe('warn');
    expect(r.allBlockingPass).toBe(true);
    expect(r.instruction).toMatch(/^Ready · /);
  });
});

describe('debounce and ready hold', () => {
  it('holds a status change until it persists', () => {
    const d = new CheckDebouncer(500);
    const c = (s: 'pass' | 'fail') => [{ id: 'x', label: 'x', status: s, message: s, blocking: true }];
    expect(d.update(c('pass'), 0)[0].status).toBe('pass');
    expect(d.update(c('fail'), 100)[0].status).toBe('pass');
    expect(d.update(c('fail'), 400)[0].status).toBe('pass');
    expect(d.update(c('fail'), 650)[0].status).toBe('fail');
  });
  it('ready after the hold time, reset on failure', () => {
    const r = new ReadyTracker(1500);
    expect(r.update(true, 0).ready).toBe(false);
    expect(r.update(true, 1499).ready).toBe(false);
    expect(r.update(true, 1500).ready).toBe(true);
    expect(r.update(false, 1600).ready).toBe(false);
    expect(r.update(true, 1700).ready).toBe(false);
  });
});

function feed(segs: Segment[]) {
  const t = synthTrack({ view: 'side', segments: segs, fps: 20 });
  const a = new AutoStopDetector({ armDrop: 0.15, endDrop: 0.05, holdMs: 1000 });
  let doneAt: number | null = null;
  for (const f of t.frames) if (a.update(f.tMs, f.landmarks) === 'done' && doneAt === null) doneAt = f.tMs;
  return { a, doneAt };
}

describe('auto-stop', () => {
  it('stops ~1 s after returning to standing', () => {
    const { a, doneAt } = feed(squat({ endMs: 2000 }));
    expect(a.state).toBe('done');
    expect(a.reps).toBe(1);
    expect(doneAt).toBeGreaterThan(1000 + 1200 + 1200);
    expect(doneAt).toBeLessThan(1000 + 1200 + 1200 + 1600);
  });
  it('does not stop on a bob', () => {
    expect(feed(squat({ depth: 0.15, endMs: 2000 })).a.state).toBe('waiting');
  });
});

describe('post-recording quality check', () => {
  const live = (segs: Segment[], over: Parameters<typeof synthTrack>[0] extends infer O ? Partial<O> : never = {}) =>
    synthTrack({ view: 'side', segments: segs, fps: 20, ...over, });

  it('a clean single rep passes', () => {
    const { quality } = runQualityCheck({ liveTrack: live(squat()), view: 'side', motionMaxStd: 0.05 });
    expect(quality.checks.filter((c) => c.status !== 'pass')).toEqual([]);
    expect(quality.verdict).toBe('pass');
  });

  it('two reps fail', () => {
    const { quality } = runQualityCheck({ liveTrack: live([...squat(), ...squat().slice(1)]), view: 'side', motionMaxStd: 0.05 });
    expect(quality.checks.find((c) => c.id === 'reps')!.status).toBe('fail');
    expect(quality.verdict).toBe('fail');
  });

  it('stopping before standing again fails', () => {
    const { quality } = runQualityCheck({ liveTrack: live(squat().slice(0, 2)), view: 'side', motionMaxStd: 0.05 });
    expect(quality.checks.find((c) => c.id === 'end')!.status).toBe('fail');
  });

  it('hands leaving the frame fails with a time', () => {
    const t = live(squat(), { visibility: (f, k) => (f > 30 && f < 40 && (k === LM.LEFT_WRIST || k === LM.RIGHT_WRIST) ? 0.05 : undefined) });
    const { quality } = runQualityCheck({ liveTrack: t, view: 'side', motionMaxStd: 0.05 });
    const body = quality.checks.find((c) => c.id === 'body')!;
    expect(body.status).toBe('fail');
    expect(body.message).toMatch(/hand/);
  });

  it('wrong view, second person, phone moved', () => {
    const wrong = runQualityCheck({ liveTrack: synthTrack({ view: 'front', segments: squat(), fps: 20 }), view: 'side', motionMaxStd: 0.05 });
    expect(wrong.quality.checks.find((c) => c.id === 'view')!.status).toBe('fail');
    const two = runQualityCheck({ liveTrack: live(squat(), { multiPerson: (f) => f > 10 && f < 20 }), view: 'side', motionMaxStd: 0.05 });
    expect(two.quality.checks.find((c) => c.id === 'person')!.status).toBe('fail');
    const moved = runQualityCheck({ liveTrack: live(squat()), view: 'side', motionMaxStd: 2 });
    expect(moved.quality.checks.find((c) => c.id === 'still')!.status).toBe('fail');
  });

  it('no motion sensor is a warning, not a failure', () => {
    const { quality } = runQualityCheck({ liveTrack: live(squat()), view: 'side', motionMaxStd: null });
    expect(quality.verdict).toBe('warn');
  });
});

import { describe, expect, it } from 'vitest';
import { analyzeMovement } from '../../src/movement/analyze-movement';
import { detectReps, labelPhases } from '../../src/movement/phases';
import { classifyView } from '../../src/movement/side-and-facing';
import { cleanTrack } from '../../src/pose/clean-track';
import { lerpPose, squat, synthTrack, type Segment } from '../fixtures/synthetic';

const FPS = 30;
const frameAtMs = (ms: number) => Math.round((ms / 1000) * FPS);

describe('rep detection (hysteresis)', () => {
  it('finds one rep with start, bottom and end', () => {
    const drop = [0, 0, 0.02, 0.1, 0.3, 0.5, 0.4, 0.2, 0.04, 0, 0];
    const reps = detectReps(drop, { armDrop: 0.15, endDrop: 0.05 });
    expect(reps).toHaveLength(1);
    expect(reps[0]).toMatchObject({ startIdx: 2, bottomIdx: 5, endIdx: 8 });
  });
  it('ignores bobs below the arm level', () => {
    expect(detectReps([0, 0.08, 0.12, 0.08, 0], { armDrop: 0.15, endDrop: 0.05 })).toHaveLength(0);
  });
  it('marks a rep that never returns as incomplete', () => {
    const reps = detectReps([0, 0.2, 0.5], { armDrop: 0.15, endDrop: 0.05 });
    expect(reps[0].endIdx).toBeNull();
  });
  it('keeps reps apart when the standing level shifts after the first rep', () => {
    // After rep 1 the person stands fully, but 12% lower in the image (phone nudged / person moved).
    const drop = [0, 0, 0.3, 0.7, 0.3, 0.12, 0.12, 0.4, 0.7, 0.3, 0.12, 0.12];
    expect(detectReps(drop, { armDrop: 0.15, endDrop: 0.05 })).toHaveLength(1); // old rule: one merged rep
    const reps = detectReps(drop, { armDrop: 0.15, endDrop: 0.05, endRecovered: 0.8 });
    expect(reps).toHaveLength(2);
    expect(reps[0]).toMatchObject({ startIdx: 1, bottomIdx: 3, endIdx: 5 });
    expect(reps[1]).toMatchObject({ startIdx: 6, bottomIdx: 8, endIdx: 10 });
  });
  it('a half-way rise does not end the rep', () => {
    const reps = detectReps([0, 0.3, 0.7, 0.4, 0.7, 0.3, 0.02], { armDrop: 0.15, endDrop: 0.05, endRecovered: 0.8 });
    expect(reps).toHaveLength(1);
    expect(reps[0].endIdx).toBe(6);
  });
  it('labels phases', () => {
    const p = labelPhases(6, { startIdx: 1, bottomIdx: 3, endIdx: 5, depth: 0.5 });
    expect(p).toEqual(['standing-start', 'standing-start', 'descent', 'descent', 'ascent', 'standing-end']);
  });
});

describe('analyzeMovement on synthetic squats', () => {
  for (const view of ['side', 'front'] as const) {
    it(`${view}: one clean rep with baseline, bottom and phases`, () => {
      const t = synthTrack({ view, segments: squat({ standMs: 1000, downMs: 1200, upMs: 1200, endMs: 1000 }), noisePx: 2 });
      const { clean, longGapCount } = cleanTrack(t);
      const m = analyzeMovement(clean, { longGapCount });
      expect(m.flags).toEqual([]);
      expect(m.reps).toHaveLength(1);
      expect(m.baseline).not.toBeNull();
      expect(m.baseline!.durationMs).toBeGreaterThanOrEqual(500);
      expect(m.baseline!.endIdx).toBeLessThanOrEqual(m.rep!.startIdx + 1);
      // Bottom at the end of the descent (1000 + 1200 ms), within 2 frames
      expect(Math.abs(m.bottomIdx! - frameAtMs(2200))).toBeLessThanOrEqual(2);
      expect(m.rep!.depth).toBeGreaterThan(0.5);
      expect(m.phases[0]).toBe('standing-start');
      expect(m.phases[m.bottomIdx!]).toBe('descent');
      expect(m.phases[clean.frames.length - 1]).toBe('standing-end');
      expect(m.standingEndMs).toBeGreaterThan(500);
      expect(m.baseline!.values.legLength).toBeCloseTo(740, -1);
    });
  }

  it('side view: picks the near side and the facing direction', () => {
    const m = analyzeMovement(synthTrack({ view: 'side', segments: squat(), farSideVisibility: 0.6 }));
    expect(m.side).toBe('right');
    expect(m.facing).toBe('right');
  });

  it('front view: stance and shoulder widths at baseline', () => {
    const m = analyzeMovement(synthTrack({ view: 'front', segments: squat() }));
    expect(m.baseline!.values.shoulderWidth).toBeCloseTo(350, 0);
    expect(m.baseline!.values.stanceWidth).toBeGreaterThan(150);
  });

  it('flags two reps', () => {
    const segs: Segment[] = [...squat(), ...squat().slice(1)];
    expect(analyzeMovement(synthTrack({ view: 'side', segments: segs })).flags).toContain('multiple-reps');
  });

  it('flags a bob only as no rep', () => {
    expect(analyzeMovement(synthTrack({ view: 'side', segments: squat({ depth: 0.15 }) })).flags).toContain('no-rep');
  });

  it('no still start but several reps: standing reference between reps, next rep measured', () => {
    // Starts squatting at once, pauses standing ~0.4 s between reps (like a stock multi-rep clip).
    const segs: Segment[] = [
      { ms: 100, from: 0, to: 0 },
      { ms: 1000, from: 0, to: 1 }, { ms: 1000, from: 1, to: 0 },
      { ms: 400, from: 0, to: 0 },
      { ms: 1000, from: 0, to: 0.9 }, { ms: 1000, from: 0.9, to: 0 },
      { ms: 400, from: 0, to: 0 },
      { ms: 1000, from: 0, to: 1 }, { ms: 1000, from: 1, to: 0 },
    ];
    for (const view of ['side', 'front'] as const) {
      const m = analyzeMovement(synthTrack({ view, segments: segs }));
      expect(m.flags).toContain('baseline-between-reps');
      expect(m.flags).not.toContain('no-baseline');
      expect(m.baseline).not.toBeNull();
      // Reference sits in the first pause (after ~2.1 s); the measured rep is the second one.
      expect(m.baseline!.startIdx).toBeGreaterThanOrEqual(frameAtMs(2000));
      expect(m.rep!.startIdx).toBeGreaterThanOrEqual(m.baseline!.endIdx - 1);
      expect(m.rep!.depth).toBeGreaterThan(0.4);
      expect(m.rep!.depth).toBeLessThan(0.6); // the 0.9-depth rep, not the first full-depth one
    }
  });

  it('flags a missing standing start', () => {
    const m = analyzeMovement(synthTrack({ view: 'side', segments: squat({ standMs: 100 }) }));
    expect(m.flags).toContain('no-baseline');
    expect(m.reps).toHaveLength(1);
  });

  it('flags a recording that ends at the bottom', () => {
    const segs = squat().slice(0, 2);
    const m = analyzeMovement(synthTrack({ view: 'side', segments: segs }));
    expect(m.flags).toContain('incomplete-rep');
  });

  it('flags poor visibility at the bottom', () => {
    const t = synthTrack({ view: 'front', segments: squat(), visibility: (f, k) => (f > 60 && f < 75 && k === 27 ? 0.1 : undefined) });
    expect(analyzeMovement(t).flags).toContain('low-visibility-at-bottom');
  });

  it('empty track', () => {
    const t = synthTrack({ view: 'side', segments: squat(), emptyFrames: () => true });
    expect(analyzeMovement(t).flags).toEqual(['no-person']);
  });
});

describe('view classification', () => {
  it('separates side and front', () => {
    expect(classifyView(lerpPose('side', 0), 0.3, 0.45).view).toBe('side');
    expect(classifyView(lerpPose('front', 0), 0.3, 0.45).view).toBe('front');
    expect(classifyView(lerpPose('front', 1), 0.3, 0.45).view).toBe('front');
  });
});

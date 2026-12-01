import { describe, expect, it } from 'vitest';
import { smoothSeries, smoothTrack } from '../../src/pose/smoothing';
import { fillGaps } from '../../src/pose/gaps';
import { LM } from '../../src/pose/landmark-ids';
import { squat, synthTrack } from '../fixtures/synthetic';

describe('Savitzky-Golay smoothing', () => {
  it('keeps constant and linear signals unchanged', () => {
    const lin = Array.from({ length: 20 }, (_, i) => 3 * i + 1);
    expect(smoothSeries(lin, 7).map((v) => +v!.toFixed(6))).toEqual(lin);
    expect(smoothSeries(new Array(10).fill(5), 5)).toEqual(new Array(10).fill(5));
  });

  it('reduces noise', () => {
    const noisy = Array.from({ length: 40 }, (_, i) => (i % 2 ? 1 : -1));
    const sm = smoothSeries(noisy, 7);
    const inner = sm.slice(3, -3) as number[];
    expect(Math.max(...inner.map(Math.abs))).toBeLessThan(0.3);
  });

  it('does not smooth across missing values', () => {
    const s = [1, 2, 3, null, 5, 6, 7, 8, 9, 10];
    expect(smoothSeries(s, 5)[2]).toBe(3);
  });

  it('smooths a noisy track toward the clean one', () => {
    const clean = synthTrack({ view: 'side', segments: squat() });
    const noisy = synthTrack({ view: 'side', segments: squat(), noisePx: 12 });
    const sm = smoothTrack(noisy, 7);
    const err = (t: typeof clean) =>
      t.frames.slice(5, -5).reduce((s, f, i) => s + Math.abs(f.landmarks![LM.RIGHT_KNEE].x - clean.frames[i + 5].landmarks![LM.RIGHT_KNEE].x), 0);
    expect(err(sm)).toBeLessThan(err(noisy) * 0.7);
  });
});

describe('gap filling', () => {
  it('interpolates short gaps and flags them', () => {
    const t = synthTrack({ view: 'front', segments: squat(), visibility: (f, k) => (k === LM.LEFT_KNEE && f >= 40 && f <= 41 ? 0.1 : undefined) });
    const r = fillGaps(t, 0.5, 3);
    expect(r.interpolatedCount).toBe(2);
    expect(r.longGapCount).toBe(0);
    expect(r.track.frames[40].landmarks![LM.LEFT_KNEE].flag).toBe('interp');
    expect(r.track.frames[40].landmarks![LM.LEFT_KNEE].v).toBeGreaterThan(0.5);
  });

  it('flags long gaps as low confidence', () => {
    const t = synthTrack({ view: 'front', segments: squat(), visibility: (f, k) => (k === LM.RIGHT_HEEL && f >= 40 && f < 50 ? 0.1 : undefined) });
    const r = fillGaps(t, 0.5, 3);
    expect(r.longGapCount).toBe(1);
    expect(r.track.frames[45].landmarks![LM.RIGHT_HEEL].flag).toBe('low');
  });

  it('rebuilds a short run of empty frames', () => {
    const t = synthTrack({ view: 'front', segments: squat(), emptyFrames: (f) => f === 30 });
    const r = fillGaps(t, 0.5, 3);
    expect(r.track.frames[30].landmarks).not.toBeNull();
  });

  it('side view ignores long gaps on the hidden far side', () => {
    const t = synthTrack({ view: 'side', segments: squat(), visibility: (f, k) => (k === LM.LEFT_HEEL && f >= 10 && f < 60 ? 0.1 : undefined) });
    expect(fillGaps(t, 0.5, 3).longGapCount).toBe(0);
  });
});

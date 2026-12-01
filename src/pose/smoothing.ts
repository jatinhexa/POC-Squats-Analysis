// Zero-phase Savitzky-Golay smoothing (quadratic) of landmark pixel coordinates (pure).
// Offline analysis can look ahead, so there is no lag; peaks are preserved better than a moving average.
import type { PoseTrack } from '../types/pose';
import { LANDMARK_COUNT } from './landmark-ids';

const SG_COEFFS: Record<number, { c: number[]; norm: number }> = {
  5: { c: [-3, 12, 17, 12, -3], norm: 35 },
  7: { c: [-2, 3, 6, 7, 6, 3, -2], norm: 21 },
  9: { c: [-21, 14, 39, 54, 59, 54, 39, 14, -21], norm: 231 },
  11: { c: [-36, 9, 44, 69, 84, 89, 84, 69, 44, 9, -36], norm: 429 },
};

export function smoothSeries(values: (number | null)[], window: number): (number | null)[] {
  const k = SG_COEFFS[window];
  if (!k) return [...values];
  const h = (window - 1) / 2;
  return values.map((v, i) => {
    if (v === null || i < h || i >= values.length - h) return v;
    let acc = 0;
    for (let j = -h; j <= h; j++) {
      const w = values[i + j];
      if (w === null) return v; // incomplete window: keep raw
      acc += k.c[j + h] * w;
    }
    return acc / k.norm;
  });
}

/** Smooths x, y, z of every landmark. Low-confidence landmarks are left raw and break windows. */
export function smoothTrack(track: PoseTrack, window: number): PoseTrack {
  if (!SG_COEFFS[window]) return track;
  const frames = track.frames.map((f) => ({ ...f, landmarks: f.landmarks ? f.landmarks.map((l) => ({ ...l })) : null }));
  for (let i = 0; i < LANDMARK_COUNT; i++) {
    for (const axis of ['x', 'y', 'z'] as const) {
      const vals = track.frames.map((f) => {
        const l = f.landmarks?.[i];
        return l && l.flag !== 'low' ? l[axis] : null;
      });
      const sm = smoothSeries(vals, window);
      frames.forEach((f, fi) => {
        if (f.landmarks && sm[fi] !== null) f.landmarks[i][axis] = sm[fi]!;
      });
    }
  }
  return { ...track, frames };
}

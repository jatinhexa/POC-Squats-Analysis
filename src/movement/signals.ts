// Body signals derived from landmarks (pure).
import type { Landmark, Point, PoseFrame, PoseTrack } from '../types/pose';
import { LM } from '../pose/landmark-ids';
import { dist, mean, midpoint } from '../geometry/angles';
import { percentile } from '../geometry/stats';

export const hipMid = (l: Landmark[]): Point => midpoint(l[LM.LEFT_HIP], l[LM.RIGHT_HIP]);
export const ankleMid = (l: Landmark[]): Point => midpoint(l[LM.LEFT_ANKLE], l[LM.RIGHT_ANKLE]);
export const shoulderMid = (l: Landmark[]): Point => midpoint(l[LM.LEFT_SHOULDER], l[LM.RIGHT_SHOULDER]);

export function footCentre(l: Landmark[], side: 'left' | 'right'): Point {
  return side === 'left'
    ? mean([l[LM.LEFT_ANKLE], l[LM.LEFT_HEEL], l[LM.LEFT_FOOT_INDEX]])
    : mean([l[LM.RIGHT_ANKLE], l[LM.RIGHT_HEEL], l[LM.RIGHT_FOOT_INDEX]]);
}

export function stanceWidth(l: Landmark[]): number {
  return dist(footCentre(l, 'left'), footCentre(l, 'right'));
}

export function shoulderWidth(l: Landmark[]): number {
  return dist(l[LM.LEFT_SHOULDER], l[LM.RIGHT_SHOULDER]);
}

/** Leg length: high percentile of hip-mid -> ankle-mid distance (standing is the longest). */
export function legLength(frames: PoseFrame[], pct: number): number {
  const d = frames.filter((f) => f.landmarks).map((f) => dist(hipMid(f.landmarks!), ankleMid(f.landmarks!)));
  return d.length ? percentile(d, pct) : NaN;
}

export function hipYSeries(track: PoseTrack): number[] {
  return track.frames.map((f) => (f.landmarks ? hipMid(f.landmarks).y : NaN));
}

/** Hip drop relative to a reference standing hip y, as a fraction of leg length. */
export function hipDropSeries(hipY: number[], refY: number, leg: number): number[] {
  return hipY.map((y) => (Number.isFinite(y) ? (y - refY) / leg : NaN));
}

/** Central-difference speed of a series in units per second (NaN where unknown). */
export function speedSeries(values: number[], tMs: number[]): number[] {
  const n = values.length;
  return values.map((_, i) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    if (a === b || !Number.isFinite(values[a]) || !Number.isFinite(values[b])) return NaN;
    const dt = (tMs[b] - tMs[a]) / 1000;
    return dt > 0 ? (values[b] - values[a]) / dt : NaN;
  });
}

// Standing baseline: the first still, upright window before the descent (pure).
import type { Landmark, PoseFrame } from '../types/pose';
import type { Baseline } from '../types/movement';
import { LANDMARK_COUNT } from '../pose/landmark-ids';
import { median } from '../geometry/stats';
import { hipMid, shoulderWidth, stanceWidth } from './signals';

export interface BaselineOptions {
  standingMaxDrop: number;
  standingMaxSpeed: number;
  minMs: number;
  maxMs: number;
  legLength: number;
}

/**
 * @param drop   hip drop per frame (fraction of leg length)
 * @param speed  hip drop speed per frame (leg lengths / s)
 * @param before only frames before this index are considered (the first rep's start + 1)
 * @param from   first frame to consider (e.g. the end of a previous rep)
 */
export function findBaseline(
  frames: PoseFrame[],
  drop: number[],
  speed: number[],
  before: number,
  o: BaselineOptions,
  from = 0,
): Baseline | null {
  const limit = Math.min(before, frames.length);
  const standing = (i: number) =>
    !!frames[i].landmarks &&
    Number.isFinite(drop[i]) &&
    drop[i] < o.standingMaxDrop &&
    (!Number.isFinite(speed[i]) || Math.abs(speed[i]) < o.standingMaxSpeed);

  let i = Math.max(0, from);
  while (i < limit) {
    if (!standing(i)) {
      i++;
      continue;
    }
    const runStart = i;
    while (i < limit && standing(i)) i++;
    const runEnd = i - 1;
    const dur = frames[runEnd].tMs - frames[runStart].tMs;
    if (dur >= o.minMs) {
      // Use the last <= maxMs of the run (closest to the descent).
      let wStart = runStart;
      while (wStart < runEnd && frames[runEnd].tMs - frames[wStart].tMs > o.maxMs) wStart++;
      return {
        startIdx: wStart,
        endIdx: runEnd,
        durationMs: frames[runEnd].tMs - frames[wStart].tMs,
        values: baselineValues(frames.slice(wStart, runEnd + 1), o.legLength),
      };
    }
  }
  return null;
}

/** Per-landmark medians over the window plus derived widths. */
export function baselineValues(window: PoseFrame[], legLength: number) {
  const valid = window.filter((f) => f.landmarks);
  const landmarks: Landmark[] = [];
  for (let k = 0; k < LANDMARK_COUNT; k++) {
    const ls = valid.map((f) => f.landmarks![k]);
    landmarks.push({
      x: median(ls.map((l) => l.x)),
      y: median(ls.map((l) => l.y)),
      z: median(ls.map((l) => l.z)),
      v: median(ls.map((l) => l.v)),
    });
  }
  return {
    landmarks,
    hipMid: hipMid(landmarks),
    legLength,
    shoulderWidth: shoulderWidth(landmarks),
    stanceWidth: stanceWidth(landmarks),
  };
}

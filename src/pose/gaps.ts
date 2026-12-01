// Fills short landmark gaps by linear interpolation and flags the rest as low confidence (pure).
import type { Landmark, PoseTrack } from '../types/pose';
import { LANDMARK_COUNT, REQUIRED_LANDMARKS } from './landmark-ids';

export interface GapResult {
  track: PoseTrack;
  /** Number of gaps longer than maxGapFrames on required landmarks */
  longGapCount: number;
  interpolatedCount: number;
}

export function fillGaps(track: PoseTrack, minVisibility: number, maxGapFrames: number): GapResult {
  const n = track.frames.length;
  // series[i][f]: landmark i on frame f (null when the frame has no person)
  const series: (Landmark | null)[][] = [];
  for (let i = 0; i < LANDMARK_COUNT; i++) {
    series.push(track.frames.map((f) => (f.landmarks ? { ...f.landmarks[i] } : null)));
  }
  // Side view: the far side is often hidden; only count long gaps on the better-seen side.
  let countFor = REQUIRED_LANDMARKS;
  if (track.view === 'side') {
    const meanVis = (odd: boolean) => {
      let s = 0, c = 0;
      for (const f of track.frames) {
        if (!f.landmarks) continue;
        for (const k of REQUIRED_LANDMARKS) if ((k % 2 === 1) === odd) { s += f.landmarks[k].v; c++; }
      }
      return c ? s / c : 0;
    };
    const leftBetter = meanVis(true) >= meanVis(false); // odd indices = left
    countFor = REQUIRED_LANDMARKS.filter((k) => (k % 2 === 1) === leftBetter);
  }
  const required = new Set(countFor);
  let longGapCount = 0;
  let interpolatedCount = 0;

  for (let i = 0; i < LANDMARK_COUNT; i++) {
    const s = series[i];
    const ok = (f: number) => !!s[f] && s[f]!.v >= minVisibility;
    let f = 0;
    while (f < n) {
      if (ok(f)) {
        f++;
        continue;
      }
      const start = f;
      while (f < n && !ok(f)) f++;
      const end = f - 1; // inclusive gap
      const len = end - start + 1;
      const before = start - 1;
      const after = f < n ? f : -1;
      if (len <= maxGapFrames && before >= 0 && after >= 0) {
        const a = s[before]!;
        const b = s[after]!;
        for (let g = start; g <= end; g++) {
          const r = (g - before) / (after - before);
          s[g] = {
            x: a.x + (b.x - a.x) * r,
            y: a.y + (b.y - a.y) * r,
            z: a.z + (b.z - a.z) * r,
            v: Math.min(a.v, b.v),
            flag: 'interp',
          };
          interpolatedCount++;
        }
      } else {
        if (required.has(i)) longGapCount++;
        for (let g = start; g <= end; g++) if (s[g]) s[g]!.flag = 'low';
      }
    }
  }

  const frames = track.frames.map((fr, fi) => {
    if (fr.landmarks) return { ...fr, landmarks: series.map((s) => s[fi]!) };
    // Whole frame was empty: rebuild only if every landmark could be interpolated
    const all = series.map((s) => s[fi]);
    return all.every((l) => l) ? { ...fr, landmarks: all as Landmark[] } : { ...fr };
  });
  return { track: { ...track, frames }, longGapCount, interpolatedCount };
}

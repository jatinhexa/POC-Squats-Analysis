// Rep detection with hysteresis on hip drop, and phase labelling (pure).
import type { Phase, Rep } from '../types/movement';

export interface RepThresholds {
  /** Drop that "arms" a rep (smaller dips are bobs) */
  armDrop: number;
  /** Drop at which a rep starts / ends (back near standing) */
  endDrop: number;
  /**
   * A rep also ends once the hip has regained this fraction of its depth (e.g. 0.8 = back up 80 % of the way).
   * Keeps reps apart when the standing level in the image shifts (phone nudged, person moved) and the hip
   * never returns within endDrop of the first standing height. Omit to use endDrop only.
   */
  endRecovered?: number;
}

/**
 * Finds reps in a hip-drop series (0 = standing, positive = lower).
 * A rep is armed when drop >= armDrop; it starts at the last frame before that with drop <= endDrop (or, when
 * the standing level has shifted, at the highest hip point since the previous rep), its bottom is the largest
 * drop, and it ends at the first frame after the bottom with drop <= endDrop or back up endRecovered of the depth.
 */
export function detectReps(drop: number[], th: RepThresholds): Rep[] {
  const reps: Rep[] = [];
  let lastEnd = -1;
  let inRep = false;
  let start = 0;
  let bottom = 0;
  let maxD = -Infinity;

  for (let i = 0; i < drop.length; i++) {
    const d = drop[i];
    if (!Number.isFinite(d)) continue;
    if (!inRep) {
      if (d >= th.armDrop) {
        start = -1;
        let highest = lastEnd + 1;
        for (let j = i - 1; j > lastEnd; j--) {
          if (!Number.isFinite(drop[j])) continue;
          if (drop[j] <= th.endDrop) {
            start = j;
            break;
          }
          if (!Number.isFinite(drop[highest]) || drop[j] <= drop[highest]) highest = j;
        }
        if (start < 0) start = highest;
        inRep = true;
        bottom = i;
        maxD = d;
      }
    } else {
      if (d > maxD) {
        maxD = d;
        bottom = i;
      }
      const endLevel = th.endRecovered === undefined ? th.endDrop : Math.max(th.endDrop, maxD * (1 - th.endRecovered));
      if (d <= endLevel) {
        reps.push({ startIdx: start, bottomIdx: bottom, endIdx: i, depth: maxD });
        inRep = false;
        lastEnd = i;
      }
    }
  }
  if (inRep) reps.push({ startIdx: start, bottomIdx: bottom, endIdx: null, depth: maxD });
  return reps;
}

/** Phase of every frame relative to one rep. */
export function labelPhases(n: number, rep: Rep | null): (Phase | null)[] {
  return Array.from({ length: n }, (_, i) => {
    if (!rep) return null;
    if (i <= rep.startIdx) return 'standing-start';
    if (i <= rep.bottomIdx) return 'descent';
    if (rep.endIdx === null || i < rep.endIdx) return 'ascent';
    return 'standing-end';
  });
}

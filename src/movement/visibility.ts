// Which required body parts are not visible (pure).
// Side view: the far side is hidden behind the body, so a joint counts as visible when EITHER side is.
// Front view: both sides must be visible.
import type { Landmark, View } from '../types/pose';
import { SIDE_LM, type Joint } from '../pose/landmark-ids';

export const REQUIRED_JOINTS: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'heel', 'toe'];

const JOINT_LABEL: Record<Joint, string> = {
  shoulder: 'shoulder', elbow: 'elbow', wrist: 'hand', hip: 'hip',
  knee: 'knee', ankle: 'ankle', heel: 'heel', toe: 'toes',
};

export interface MissingPart {
  joint: Joint;
  /** Side that is missing (front view), or null when both are (side view) */
  side: 'left' | 'right' | null;
  label: string;
}

export function missingParts(l: Landmark[], view: View, minVis: number): MissingPart[] {
  const out: MissingPart[] = [];
  for (const j of REQUIRED_JOINTS) {
    const vl = l[SIDE_LM.left[j]].v;
    const vr = l[SIDE_LM.right[j]].v;
    if (view === 'side') {
      if (Math.max(vl, vr) < minVis) out.push({ joint: j, side: null, label: JOINT_LABEL[j] });
    } else {
      if (vl < minVis) out.push({ joint: j, side: 'left', label: `left ${JOINT_LABEL[j]}` });
      if (vr < minVis) out.push({ joint: j, side: 'right', label: `right ${JOINT_LABEL[j]}` });
    }
  }
  return out;
}

/** Landmarks that are visible enough to use for edge / size checks. */
export function visiblePoints(l: Landmark[], view: View, minVis: number): Landmark[] {
  const pts: Landmark[] = [];
  for (const j of REQUIRED_JOINTS) {
    const a = l[SIDE_LM.left[j]];
    const b = l[SIDE_LM.right[j]];
    if (view === 'side') {
      const best = a.v >= b.v ? a : b;
      if (best.v >= minVis) pts.push(best);
    } else {
      if (a.v >= minVis) pts.push(a);
      if (b.v >= minVis) pts.push(b);
    }
  }
  return pts;
}

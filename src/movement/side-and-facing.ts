// View facts: view classification, measured side, facing direction (pure).
import type { Landmark, PoseFrame } from '../types/pose';
import { LM, SIDE_LM, type Side } from '../pose/landmark-ids';
import { dist } from '../geometry/angles';
import { hipMid, shoulderMid } from './signals';

export interface ViewGuess {
  view: 'side' | 'front' | 'unclear';
  /** (shoulder width + hip width) / 2 / torso length */
  ratio: number;
}

/** Side-on bodies show narrow shoulders and hips in the image; front-on bodies show them wide. */
export function classifyView(l: Landmark[], sideMax: number, frontMin: number): ViewGuess {
  const torso = dist(shoulderMid(l), hipMid(l));
  if (!(torso > 0)) return { view: 'unclear', ratio: NaN };
  const width = (dist(l[LM.LEFT_SHOULDER], l[LM.RIGHT_SHOULDER]) + dist(l[LM.LEFT_HIP], l[LM.RIGHT_HIP])) / 2;
  const ratio = width / torso;
  if (ratio <= sideMax) return { view: 'side', ratio };
  if (ratio >= frontMin) return { view: 'front', ratio };
  return { view: 'unclear', ratio };
}

const SIDE_JOINTS = ['shoulder', 'hip', 'knee', 'ankle', 'heel', 'toe'] as const;

/** The side nearest the camera: higher mean visibility; ties (< 0.05) broken by lower MediaPipe z. */
export function chooseSide(frames: PoseFrame[]): Side {
  let visL = 0, visR = 0, zL = 0, zR = 0, n = 0;
  for (const f of frames) {
    if (!f.landmarks) continue;
    for (const j of SIDE_JOINTS) {
      visL += f.landmarks[SIDE_LM.left[j]].v;
      visR += f.landmarks[SIDE_LM.right[j]].v;
      zL += f.landmarks[SIDE_LM.left[j]].z;
      zR += f.landmarks[SIDE_LM.right[j]].z;
    }
    n++;
  }
  if (n === 0) return 'right';
  const dv = (visL - visR) / (n * SIDE_JOINTS.length);
  if (Math.abs(dv) >= 0.05) return dv > 0 ? 'left' : 'right';
  return zL <= zR ? 'left' : 'right';
}

/** Direction the toes point in the image: foot_index.x - heel.x (> 0 = facing image right). */
export function facingDirection(l: Landmark[], side: Side): 'left' | 'right' {
  const s = SIDE_LM[side];
  return l[s.toe].x - l[s.heel].x >= 0 ? 'right' : 'left';
}

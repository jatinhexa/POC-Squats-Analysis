// Synthetic overhead-squat landmark tracks (1080x1920 portrait pixels) for unit tests.
import type { Landmark, PoseFrame, PoseTrack, View } from '../../src/types/pose';
import { LM, LANDMARK_COUNT } from '../../src/pose/landmark-ids';

type XY = [number, number];
type Pose = Partial<Record<number, XY>>;

// Side view, facing image-right, right side nearer the camera.
const SIDE_STAND: Pose = {
  [LM.NOSE]: [560, 420],
  [LM.LEFT_SHOULDER]: [538, 520], [LM.RIGHT_SHOULDER]: [545, 520],
  [LM.LEFT_ELBOW]: [553, 380], [LM.RIGHT_ELBOW]: [560, 380],
  [LM.LEFT_WRIST]: [568, 250], [LM.RIGHT_WRIST]: [575, 250],
  [LM.LEFT_HIP]: [528, 960], [LM.RIGHT_HIP]: [533, 960],
  [LM.LEFT_KNEE]: [538, 1330], [LM.RIGHT_KNEE]: [543, 1330],
  [LM.LEFT_ANKLE]: [528, 1700], [LM.RIGHT_ANKLE]: [533, 1700],
  [LM.LEFT_HEEL]: [498, 1740], [LM.RIGHT_HEEL]: [503, 1740],
  [LM.LEFT_FOOT_INDEX]: [618, 1745], [LM.RIGHT_FOOT_INDEX]: [623, 1745],
};
const SIDE_BOTTOM: Pose = {
  [LM.NOSE]: [640, 900],
  [LM.LEFT_SHOULDER]: [565, 1000], [LM.RIGHT_SHOULDER]: [572, 1000],
  [LM.LEFT_ELBOW]: [620, 850], [LM.RIGHT_ELBOW]: [627, 850],
  [LM.LEFT_WRIST]: [690, 700], [LM.RIGHT_WRIST]: [697, 700],
  [LM.LEFT_HIP]: [430, 1400], [LM.RIGHT_HIP]: [435, 1400],
  [LM.LEFT_KNEE]: [650, 1385], [LM.RIGHT_KNEE]: [655, 1385],
};

// Front view, facing the camera: participant's LEFT is on the image RIGHT.
const FRONT_STAND: Pose = {
  [LM.NOSE]: [540, 420],
  [LM.LEFT_SHOULDER]: [715, 520], [LM.RIGHT_SHOULDER]: [365, 520],
  [LM.LEFT_ELBOW]: [740, 370], [LM.RIGHT_ELBOW]: [340, 370],
  [LM.LEFT_WRIST]: [720, 230], [LM.RIGHT_WRIST]: [360, 230],
  [LM.LEFT_HIP]: [625, 960], [LM.RIGHT_HIP]: [455, 960],
  [LM.LEFT_KNEE]: [630, 1330], [LM.RIGHT_KNEE]: [450, 1330],
  [LM.LEFT_ANKLE]: [640, 1700], [LM.RIGHT_ANKLE]: [440, 1700],
  [LM.LEFT_HEEL]: [635, 1740], [LM.RIGHT_HEEL]: [445, 1740],
  [LM.LEFT_FOOT_INDEX]: [665, 1760], [LM.RIGHT_FOOT_INDEX]: [415, 1760],
};
const FRONT_BOTTOM: Pose = {
  [LM.NOSE]: [540, 900],
  [LM.LEFT_SHOULDER]: [715, 1000], [LM.RIGHT_SHOULDER]: [365, 1000],
  [LM.LEFT_ELBOW]: [745, 850], [LM.RIGHT_ELBOW]: [335, 850],
  [LM.LEFT_WRIST]: [725, 700], [LM.RIGHT_WRIST]: [355, 700],
  [LM.LEFT_HIP]: [625, 1400], [LM.RIGHT_HIP]: [455, 1400],
  [LM.LEFT_KNEE]: [660, 1360], [LM.RIGHT_KNEE]: [420, 1360],
};

const TEMPLATES: Record<View, { stand: Pose; bottom: Pose }> = {
  side: { stand: SIDE_STAND, bottom: SIDE_BOTTOM },
  front: { stand: FRONT_STAND, bottom: FRONT_BOTTOM },
};

export interface Segment {
  ms: number;
  from: number;
  to: number;
}

/** Stand -> down -> up -> stand, with depth 1 = full squat. */
export function squat(o: { standMs?: number; downMs?: number; upMs?: number; endMs?: number; depth?: number } = {}): Segment[] {
  const d = o.depth ?? 1;
  return [
    { ms: o.standMs ?? 1000, from: 0, to: 0 },
    { ms: o.downMs ?? 1200, from: 0, to: d },
    { ms: o.upMs ?? 1200, from: d, to: 0 },
    { ms: o.endMs ?? 1000, from: 0, to: 0 },
  ];
}

export interface SynthOptions {
  view: View;
  segments: Segment[];
  fps?: number;
  width?: number;
  height?: number;
  /** Uniform pixel noise amplitude (deterministic) */
  noisePx?: number;
  /** Per-landmark visibility override: (frameIndex, landmarkIndex) => visibility | undefined */
  visibility?: (f: number, k: number) => number | undefined;
  /** Frames with no person detected */
  emptyFrames?: (f: number) => boolean;
  /** Frames where 2 people are detected */
  multiPerson?: (f: number) => boolean;
  /** Visibility of the far (left) side in the side view */
  farSideVisibility?: number;
}

export function lerpPose(view: View, s: number): Landmark[] {
  const { stand, bottom } = TEMPLATES[view];
  const out: Landmark[] = [];
  for (let k = 0; k < LANDMARK_COUNT; k++) {
    const a = stand[k] ?? stand[LM.NOSE]!;
    const b = bottom[k] ?? stand[k] ?? bottom[LM.NOSE]!;
    out.push({ x: a[0] + (b[0] - a[0]) * s, y: a[1] + (b[1] - a[1]) * s, z: 0, v: 0.95 });
  }
  return out;
}

export function synthTrack(o: SynthOptions): PoseTrack {
  const fps = o.fps ?? 30;
  const frames: PoseFrame[] = [];
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff - 0.5;
  };
  let t = 0;
  for (const seg of o.segments) {
    const n = Math.max(1, Math.round((seg.ms / 1000) * fps));
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const ease = (1 - Math.cos(Math.PI * u)) / 2;
      const s = seg.from + (seg.to - seg.from) * ease;
      const idx = frames.length;
      let lms: Landmark[] | null = lerpPose(o.view, s);
      lms.forEach((l, k) => {
        l.x += (o.noisePx ?? 0) * rnd();
        l.y += (o.noisePx ?? 0) * rnd();
        if (o.view === 'side') {
          const left = k >= 11 && k % 2 === 1;
          l.v = left ? (o.farSideVisibility ?? 0.7) : 0.95;
          l.z = left ? 0.1 : -0.1;
        }
        const v = o.visibility?.(idx, k);
        if (v !== undefined) l.v = v;
      });
      if (o.emptyFrames?.(idx)) lms = null;
      frames.push({ index: idx, tMs: t, landmarks: lms, poseCount: lms ? (o.multiPerson?.(idx) ? 2 : 1) : 0 });
      t += 1000 / fps;
    }
  }
  return { view: o.view, width: o.width ?? 1080, height: o.height ?? 1920, source: 'full', model: 'synthetic', frames };
}

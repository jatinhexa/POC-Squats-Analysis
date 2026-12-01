// MediaPipe Pose Landmarker loading (self-hosted wasm + models, GPU with CPU fallback)
// and conversion of results to pixel landmarks.
import { FilesetResolver, PoseLandmarker, type PoseLandmarkerResult } from '@mediapipe/tasks-vision';
import type { Landmark } from '../types/pose';

export type ModelKind = 'lite' | 'full' | 'heavy';

export interface LoadedLandmarker {
  landmarker: PoseLandmarker;
  delegate: 'GPU' | 'CPU';
  model: ModelKind;
}

const BASE = import.meta.env.BASE_URL;
const REMOTE_MODEL = (k: ModelKind) =>
  `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${k}/float16/1/pose_landmarker_${k}.task`;

let filesetPromise: ReturnType<typeof FilesetResolver.forVisionTasks> | null = null;

/** Local model if it is served (not the SPA index.html fallback), else Google's hosted copy. */
async function modelUrl(kind: ModelKind): Promise<string> {
  const local = `${BASE}models/pose_landmarker_${kind}.task`;
  try {
    const res = await fetch(local, { method: 'HEAD' });
    const type = res.headers.get('content-type') ?? '';
    if (res.ok && !type.includes('text/html')) return local;
  } catch {
    /* fall through */
  }
  return REMOTE_MODEL(kind);
}

export async function createLandmarker(kind: ModelKind, numPoses = 1): Promise<LoadedLandmarker> {
  filesetPromise ??= FilesetResolver.forVisionTasks(`${BASE}mediapipe/wasm`);
  const fileset = await filesetPromise;
  const path = await modelUrl(kind);
  let lastErr: unknown;
  for (const delegate of ['GPU', 'CPU'] as const) {
    try {
      const landmarker = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: path, delegate },
        runningMode: 'VIDEO',
        numPoses,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputSegmentationMasks: false,
      });
      return { landmarker, delegate, model: kind };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Could not load the pose model');
}

/** Shared lite landmarker for the live preview (2 poses so a second person can be detected). */
let livePromise: Promise<LoadedLandmarker> | null = null;
export function getLiveLandmarker(): Promise<LoadedLandmarker> {
  livePromise ??= createLandmarker('lite', 2).catch((e) => {
    livePromise = null;
    throw e;
  });
  return livePromise;
}

export function closeLiveLandmarker(): void {
  void livePromise?.then((l) => l.landmarker.close()).catch(() => undefined);
  livePromise = null;
}

/**
 * Converts a result to PIXEL landmarks of the main person (largest body in the image).
 * Pixels, not normalised 0..1: angles on normalised coordinates are distorted for non-square frames.
 */
export function toPixelLandmarks(result: PoseLandmarkerResult, width: number, height: number): { landmarks: Landmark[] | null; poseCount: number } {
  const poses = result.landmarks ?? [];
  if (poses.length === 0) return { landmarks: null, poseCount: 0 };
  let best = 0;
  let bestSize = -1;
  poses.forEach((p, i) => {
    const ys = p.map((l) => l.y);
    const xs = p.map((l) => l.x);
    const size = (Math.max(...ys) - Math.min(...ys)) * (Math.max(...xs) - Math.min(...xs));
    if (size > bestSize) {
      bestSize = size;
      best = i;
    }
  });
  const landmarks = poses[best].map((l) => ({
    x: l.x * width,
    y: l.y * height,
    z: l.z,
    v: l.visibility ?? 0,
  }));
  return { landmarks, poseCount: poses.length };
}

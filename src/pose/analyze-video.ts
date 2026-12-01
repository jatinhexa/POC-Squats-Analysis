// Full-model, frame-by-frame landmark extraction from a kept video (Module 7).
import type { PoseFrame, PoseTrack, View } from '../types/pose';
import { createLandmarker, toPixelLandmarks, type ModelKind } from './landmarker';
import { disposeVideo, loadVideo, seekFrame } from './frame-stepper';

export interface AnalyzeVideoOptions {
  view: View;
  model: ModelKind;
  /** Nominal fps of the recording (actual camera setting); sets the seek step */
  fps: number;
  /** Only analyse this window of the video (ms) */
  windowMs?: [number, number];
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

export interface AnalyzeVideoResult {
  track: PoseTrack;
  delegate: 'GPU' | 'CPU';
  elapsedMs: number;
  durationMs: number;
}

export async function analyzeVideo(blob: Blob, o: AnalyzeVideoOptions): Promise<AnalyzeVideoResult> {
  const t0 = performance.now();
  const { landmarker, delegate } = await createLandmarker(o.model, 1);
  const { video, url, durationSec } = await loadVideo(blob);
  try {
    const W = video.videoWidth;
    const H = video.videoHeight;
    const fps = o.fps > 0 && o.fps <= 240 ? o.fps : 30;
    const step = 1 / fps;
    const start = Math.max(0, (o.windowMs?.[0] ?? 0) / 1000);
    const end = Math.min(durationSec, (o.windowMs?.[1] ?? durationSec * 1000) / 1000);
    const total = Math.max(1, Math.ceil((end - start) / step));
    const frames: PoseFrame[] = [];
    let lastMedia = -1;
    let lastTs = -1;

    for (let k = 0; k < total; k++) {
      if (o.signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
      // Aim at the middle of each frame interval so rounding lands on the intended frame.
      const target = Math.min(end, start + (k + 0.5) * step);
      const media = await seekFrame(video, target);
      o.onProgress?.(k + 1, total);
      if (media <= lastMedia + 1e-4) continue; // same frame presented again (variable frame rate)
      lastMedia = media;
      const ts = Math.max(lastTs + 1, Math.round(media * 1000));
      lastTs = ts;
      const result = landmarker.detectForVideo(video, ts);
      const px = toPixelLandmarks(result, W, H);
      frames.push({ index: frames.length, tMs: media * 1000, landmarks: px.landmarks, poseCount: px.poseCount });
    }

    return {
      track: { view: o.view, width: W, height: H, source: 'full', model: o.model, frames },
      delegate,
      elapsedMs: performance.now() - t0,
      durationMs: durationSec * 1000,
    };
  } finally {
    disposeVideo(video, url);
    landmarker.close();
  }
}

// Runs the lite pose model on the live camera preview at a throttled rate (Module 5/6).
import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from '../types/pose';
import { toPixelLandmarks } from '../pose/landmarker';

export interface LiveResult {
  /** performance.now() when the frame was processed */
  nowMs: number;
  landmarks: Landmark[] | null;
  poseCount: number;
  width: number;
  height: number;
}

type VideoWithRvfc = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number) => void) => number;
  cancelVideoFrameCallback?: (h: number) => void;
};

export class LivePoseLoop {
  private running = false;
  private lastRun = 0;
  private lastTs = 0;
  private handle = 0;
  private intervalMs = 0;

  constructor(
    private video: VideoWithRvfc,
    private landmarker: PoseLandmarker,
    private onResult: (r: LiveResult) => void,
  ) {}

  /** fps = 0 runs on every new preview frame. */
  start(fps: number): void {
    this.setFps(fps);
    if (this.running) return;
    this.running = true;
    this.schedule();
  }

  setFps(fps: number): void {
    this.intervalMs = fps > 0 ? 1000 / fps : 0;
  }

  stop(): void {
    this.running = false;
    if (this.video.cancelVideoFrameCallback) this.video.cancelVideoFrameCallback(this.handle);
    else cancelAnimationFrame(this.handle);
  }

  private schedule(): void {
    if (!this.running) return;
    const cb = () => this.tick();
    this.handle = this.video.requestVideoFrameCallback ? this.video.requestVideoFrameCallback(cb) : requestAnimationFrame(cb);
  }

  private tick(): void {
    if (!this.running) return;
    const now = performance.now();
    const v = this.video;
    if (v.readyState >= 2 && v.videoWidth > 0 && now - this.lastRun >= this.intervalMs) {
      this.lastRun = now;
      const ts = Math.max(this.lastTs + 1, Math.round(now)); // VIDEO mode needs increasing timestamps
      this.lastTs = ts;
      try {
        const result = this.landmarker.detectForVideo(v, ts);
        const px = toPixelLandmarks(result, v.videoWidth, v.videoHeight);
        this.onResult({ nowMs: now, ...px, width: v.videoWidth, height: v.videoHeight });
      } catch (err) {
        console.warn('live pose failed', err);
      }
    }
    this.schedule();
  }
}

/** Mean luma of the whole frame, inside and outside a box (for the lighting advisory). Cheap: 48x48. */
export function measureLighting(
  video: HTMLVideoElement,
  box: { minX: number; maxX: number; minY: number; maxY: number } | null,
  canvas: HTMLCanvasElement,
): { mean: number; person: number; background: number } | null {
  const S = 48;
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !video.videoWidth) return null;
  ctx.drawImage(video, 0, 0, S, S);
  const data = ctx.getImageData(0, 0, S, S).data;
  const sx = S / video.videoWidth, sy = S / video.videoHeight;
  let all = 0, inS = 0, inN = 0, outS = 0, outN = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      all += luma;
      const inside = box && x >= box.minX * sx && x <= box.maxX * sx && y >= box.minY * sy && y <= box.maxY * sy;
      if (inside) { inS += luma; inN++; } else { outS += luma; outN++; }
    }
  }
  const mean = all / (S * S);
  return { mean, person: inN ? inS / inN : mean, background: outN ? outS / outN : mean };
}

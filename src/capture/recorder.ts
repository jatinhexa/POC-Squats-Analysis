// Records the camera stream to the ORIGINAL video file (Module 6). No re-encode, no trimming.
import fixWebmDuration from 'fix-webm-duration';
import { CAMERA_CONFIG } from '../config/camera';

export function pickMimeType(candidates: string[] = CAMERA_CONFIG.mimeTypes): string {
  if (typeof MediaRecorder === 'undefined') return '';
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
}

export interface RecordedClip {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export class ClipRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  readonly mimeType: string;

  constructor(private stream: MediaStream) {
    this.mimeType = pickMimeType();
  }

  /** Returns performance.now() at start; live-track timestamps are measured from this. */
  start(): number {
    if (typeof MediaRecorder === 'undefined') throw new Error('Recording is not supported in this browser');
    const base: MediaRecorderOptions = { videoBitsPerSecond: CAMERA_CONFIG.videoBitsPerSecond };
    if (this.mimeType) base.mimeType = this.mimeType;
    // Chrome: keyframe every ~0.5 s so frame-by-frame seeking stays fast. Unknown options are ignored elsewhere.
    const withKf = { ...base, videoKeyFrameIntervalDuration: CAMERA_CONFIG.keyFrameIntervalMs } as MediaRecorderOptions;
    try {
      this.recorder = new MediaRecorder(this.stream, withKf);
    } catch {
      this.recorder = new MediaRecorder(this.stream, base);
    }
    this.chunks = [];
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    this.recorder.start(1000);
    this.startedAt = performance.now();
    return this.startedAt;
  }

  get recording(): boolean {
    return this.recorder?.state === 'recording';
  }

  async stop(): Promise<RecordedClip> {
    const rec = this.recorder;
    if (!rec) throw new Error('Not recording');
    const done = new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
    });
    if (rec.state !== 'inactive') rec.stop();
    await done;
    const durationMs = performance.now() - this.startedAt;
    const type = (rec.mimeType || this.mimeType || 'video/webm').split(';')[0];
    let blob = new Blob(this.chunks, { type });
    if (type.includes('webm')) {
      // Chrome's WebM has no duration header, which breaks seeking in the app and in Kinovea.
      try {
        blob = await fixWebmDuration(blob, durationMs, { logger: false });
      } catch {
        /* keep the unpatched file */
      }
    }
    this.recorder = null;
    return { blob, mimeType: rec.mimeType || type, durationMs };
  }
}

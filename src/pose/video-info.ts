// Facts about an uploaded video file: displayed size, duration and real frame rate.
import { readMp4Info } from './mp4-info';
import { disposeVideo, estimateFps, loadVideo } from './frame-stepper';

export interface VideoInfo {
  width: number;
  height: number;
  durationMs: number;
  fps: number;
  /** Where the fps came from: the file header (exact) or a timed playback estimate */
  fpsSource: 'file' | 'estimate';
}

export async function readVideoInfo(file: Blob): Promise<VideoInfo> {
  const { video, url, durationSec } = await loadVideo(file);
  const width = video.videoWidth;
  const height = video.videoHeight;
  disposeVideo(video, url);
  const mp4 = await readMp4Info(file).catch(() => null);
  if (mp4 && mp4.fps > 1 && mp4.fps < 241) {
    return { width, height, durationMs: durationSec * 1000, fps: mp4.fps, fpsSource: 'file' };
  }
  return { width, height, durationMs: durationSec * 1000, fps: await estimateFps(file, 30), fpsSource: 'estimate' };
}

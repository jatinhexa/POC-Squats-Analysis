// Steps through a recorded video frame by frame and reports each frame's REAL media timestamp.
// Seeking (not playback) so no frame is dropped when inference is slower than real time.

type VideoWithRvfc = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
};

export async function loadVideo(blob: Blob): Promise<{ video: VideoWithRvfc; url: string; durationSec: number }> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video') as VideoWithRvfc;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  // Must be in the DOM (and painted) for requestVideoFrameCallback to fire.
  Object.assign(video.style, { position: 'fixed', left: '0', top: '0', width: '2px', height: '2px', opacity: '0.01', pointerEvents: 'none' });
  document.body.appendChild(video);
  video.src = url;
  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('This video could not be opened'));
  });
  let durationSec = video.duration;
  if (!Number.isFinite(durationSec)) {
    // Unpatched WebM: force the browser to find the real duration.
    video.currentTime = 1e7;
    await new Promise<void>((r) => (video.ontimeupdate = () => r()));
    video.ontimeupdate = null;
    durationSec = video.duration;
    video.currentTime = 0;
  }
  // Make sure the first frame is decoded.
  if (video.readyState < 2) await new Promise<void>((r) => video.addEventListener('loadeddata', () => r(), { once: true }));
  return { video, url, durationSec };
}

export function disposeVideo(video: HTMLVideoElement, url: string): void {
  video.removeAttribute('src');
  video.load();
  video.remove();
  URL.revokeObjectURL(url);
}

/** Seeks and resolves with the presented frame's media time (seconds). */
export function seekFrame(video: VideoWithRvfc, timeSec: number): Promise<number> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (t: number) => {
      if (!settled) {
        settled = true;
        resolve(t);
      }
    };
    video.requestVideoFrameCallback?.((_, meta) => finish(meta.mediaTime));
    video.addEventListener(
      'seeked',
      () => {
        // rVFC fires once the new frame is decoded and shown; large (4K) frames can take a few hundred ms.
        // Fall back to currentTime only if it never fires (e.g. a hidden page).
        setTimeout(() => finish(video.currentTime), 'requestVideoFrameCallback' in video ? 1000 : 0);
      },
      { once: true },
    );
    video.currentTime = timeSec;
  });
}

/** Captures the current video frame to a canvas. */
export function grabCanvas(video: HTMLVideoElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  c.getContext('2d')!.drawImage(video, 0, 0);
  return c;
}

/**
 * Estimates a video file's frame rate by playing ~1 s muted and timing the presented frames.
 * Used for files that were not recorded in the app (the app stores the camera fps itself).
 */
export async function estimateFps(blob: Blob, fallback = 30): Promise<number> {
  const { video, url } = await loadVideo(blob);
  try {
    if (!('requestVideoFrameCallback' in video)) return fallback;
    const times: number[] = [];
    await new Promise<void>((resolve) => {
      const done = () => { video.pause(); resolve(); };
      const cb = (_: number, meta: { mediaTime: number }) => {
        times.push(meta.mediaTime);
        if (times.length >= 25) done();
        else video.requestVideoFrameCallback!(cb);
      };
      video.requestVideoFrameCallback!(cb);
      video.play().catch(done);
      setTimeout(done, 2500);
    });
    const d = times.slice(1).map((t, i) => t - times[i]).filter((x) => x > 0.001).sort((a, b) => a - b);
    if (d.length < 5) return fallback;
    const step = d[Math.floor(d.length / 2)];
    return Math.round((1 / step) * 100) / 100;
  } finally {
    disposeVideo(video, url);
  }
}

/** Canvas of the frame at timeMs (for key-frame images). */
export async function frameAt(blob: Blob, timeMs: number): Promise<HTMLCanvasElement> {
  const { video, url } = await loadVideo(blob);
  try {
    await seekFrame(video, timeMs / 1000);
    return grabCanvas(video);
  } finally {
    disposeVideo(video, url);
  }
}

// Camera stream and recording settings (Module 3 / 6).

export const CAMERA_CONFIG = {
  /** Requested stream. Phones often ignore "ideal" values; the actual settings are read back and stored. */
  video: {
    facingMode: 'environment',
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 60, min: 24 },
  } as MediaTrackConstraints,
  /** Try to force the 1× lens when the browser exposes a zoom control. */
  preferZoom: 1,
  /** Recording container preference, first supported wins. MP4 plays and seeks reliably in Kinovea. */
  mimeTypes: [
    'video/mp4;codecs=avc1.640028',
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ],
  /** High bitrate for sharp frames (landmarks + Kinovea). */
  videoBitsPerSecond: 10_000_000,
  /** Keyframe every ~0.5 s where supported (Chrome), so frame-by-frame seeking stays fast. */
  keyFrameIntervalMs: 500,
};

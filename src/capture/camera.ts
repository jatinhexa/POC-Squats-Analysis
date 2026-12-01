// Opens the back camera and keeps it open across screens (one shared session).
import { CAMERA_CONFIG } from '../config/camera';

export interface CameraSettings {
  width: number;
  height: number;
  fps: number;
  deviceId?: string;
  label?: string;
  zoom?: number;
}

export interface CameraSession {
  stream: MediaStream;
  track: MediaStreamTrack;
  settings: CameraSettings;
  stop(): void;
}

let current: CameraSession | null = null;
let wakeLock: { release(): Promise<void> } | null = null;

export function getCameraSession(): CameraSession | null {
  return current && current.track.readyState === 'live' ? current : null;
}

export function readSettings(track: MediaStreamTrack): CameraSettings {
  const s = track.getSettings() as MediaTrackSettings & { zoom?: number };
  return {
    width: s.width ?? 0,
    height: s.height ?? 0,
    fps: s.frameRate ?? 0,
    deviceId: s.deviceId,
    label: track.label,
    zoom: s.zoom,
  };
}

export async function openCamera(deviceId?: string): Promise<CameraSession> {
  const live = getCameraSession();
  if (live && (!deviceId || live.settings.deviceId === deviceId)) return live;
  current?.stop();

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser cannot open the camera. Use Chrome (Android) or Safari (iPhone) over HTTPS.');
  }
  const video: MediaTrackConstraints = deviceId
    ? { ...CAMERA_CONFIG.video, facingMode: undefined, deviceId: { exact: deviceId } }
    : CAMERA_CONFIG.video;
  const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
  const track = stream.getVideoTracks()[0];

  // Force the 1× lens where the browser exposes zoom (avoids digital zoom / lens switching).
  try {
    const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { zoom?: { min: number; max: number } };
    if (caps.zoom && CAMERA_CONFIG.preferZoom >= caps.zoom.min && CAMERA_CONFIG.preferZoom <= caps.zoom.max) {
      await track.applyConstraints({ advanced: [{ zoom: CAMERA_CONFIG.preferZoom } as MediaTrackConstraintSet] });
    }
  } catch {
    /* zoom not supported: fine */
  }

  const session: CameraSession = {
    stream,
    track,
    settings: readSettings(track),
    stop() {
      stream.getTracks().forEach((t) => t.stop());
      if (current === session) current = null;
    },
  };
  current = session;
  void keepScreenOn();
  return session;
}

export function closeCamera(): void {
  current?.stop();
  current = null;
  void wakeLock?.release().catch(() => undefined);
  wakeLock = null;
}

/** Back-camera devices for the lens picker fallback (labels are available after permission). */
export async function listCameras(): Promise<{ deviceId: string; label: string }[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === 'videoinput')
    .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
}

/** Keeps the screen on during the assessment (Screen Wake Lock API, where supported). */
export async function keepScreenOn(): Promise<void> {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    if (nav.wakeLock && !wakeLock) wakeLock = await nav.wakeLock.request('screen');
  } catch {
    /* not supported or denied */
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && current) {
      wakeLock = null;
      void keepScreenOn();
    }
  });
}

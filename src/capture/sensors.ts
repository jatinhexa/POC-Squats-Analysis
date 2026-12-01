// Phone level and stillness from the accelerometer (Module 5).
// Level uses the gravity vector, not deviceorientation angles: orientation angles are unstable when the
// phone stands upright, while gravity in the screen plane gives the image roll directly.
import { stdDev } from '../geometry/stats';
import type { Tilt } from './framing-checks';

const DEG = 180 / Math.PI;

/**
 * Tilt of an upright portrait phone from gravity in device coordinates (x right, y up the screen,
 * z out of the screen). Sign conventions differ between iOS and Android, so atan (not atan2) is used:
 * the result is the same whichever way the axes are flipped.
 * roll  = rotation in the screen plane (tilts the image's vertical)
 * pitch = lean toward / away from the participant
 */
export function tiltFromGravity(gx: number, gy: number, gz: number): Tilt {
  const rollDeg = Math.abs(gy) < 1e-6 ? 90 : Math.atan(gx / gy) * DEG;
  const pitchDeg = Math.atan(gz / Math.hypot(gx, gy)) * DEG;
  return { rollDeg, pitchDeg };
}

type MotionPermission = 'granted' | 'denied' | 'not-needed';

/** iPhone Safari needs explicit permission, and only from a user tap. */
export async function requestMotionPermission(): Promise<MotionPermission> {
  const DME = (globalThis as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  if (!DME?.requestPermission) return 'not-needed';
  try {
    return (await DME.requestPermission()) === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

interface Sample {
  t: number;
  mag: number;
}

/** Listens to devicemotion: smoothed tilt, stillness over the last second, and max std since reset. */
export class MotionMonitor {
  private g = { x: 0, y: 0, z: 0 };
  private hasData = false;
  private samples: Sample[] = [];
  private maxStd = 0;
  private handler = (e: DeviceMotionEvent) => this.onMotion(e);

  start(): void {
    window.addEventListener('devicemotion', this.handler);
  }

  stop(): void {
    window.removeEventListener('devicemotion', this.handler);
  }

  private onMotion(e: DeviceMotionEvent): void {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    const k = this.hasData ? 0.15 : 1; // low-pass for gravity
    this.g.x += (a.x - this.g.x) * k;
    this.g.y += (a.y - this.g.y) * k;
    this.g.z += (a.z - this.g.z) * k;
    this.hasData = true;
    const now = performance.now();
    this.samples.push({ t: now, mag: Math.hypot(a.x, a.y, a.z) });
    while (this.samples.length && now - this.samples[0].t > 1000) this.samples.shift();
    const s = this.stillness();
    if (s !== null) this.maxStd = Math.max(this.maxStd, s);
  }

  /** Null until the sensor has reported (desktop browsers, permission denied). */
  tilt(): Tilt | null {
    return this.hasData ? tiltFromGravity(this.g.x, this.g.y, this.g.z) : null;
  }

  /** Std-dev of acceleration magnitude over the last second (m/s²). */
  stillness(): number | null {
    return this.samples.length >= 5 ? stdDev(this.samples.map((s) => s.mag)) : null;
  }

  resetMax(): void {
    this.maxStd = 0;
  }

  maxStdSinceReset(): number | null {
    return this.hasData ? this.maxStd : null;
  }
}

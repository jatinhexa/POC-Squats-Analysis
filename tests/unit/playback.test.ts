import { describe, expect, it } from 'vitest';
import { nearestFrame } from '../../src/ui/components/MovementPlayback';
import { squat, synthTrack } from '../fixtures/synthetic';

describe('movement playback: video time -> analysed frame', () => {
  const t = synthTrack({ view: 'side', segments: squat(), fps: 30 }); // frames every 33.3 ms from 0

  it('finds the nearest analysed frame', () => {
    expect(nearestFrame(t, 0)).toBe(0);
    expect(nearestFrame(t, 34)).toBe(1);
    expect(nearestFrame(t, 2200)).toBe(66);
    expect(nearestFrame(t, 2216)).toBe(66);
    expect(nearestFrame(t, 2218)).toBe(67);
  });

  it('returns -1 outside the analysed part', () => {
    expect(nearestFrame(t, -500)).toBe(-1);
    expect(nearestFrame(t, 999_999)).toBe(-1);
  });
});

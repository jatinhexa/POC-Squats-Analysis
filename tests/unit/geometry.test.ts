import { describe, expect, it } from 'vitest';
import { angle3, angleBetween, angleFromHorizontal, angleFromVertical, towardFacing } from '../../src/geometry/angles';
import { median, percentile, stdDev } from '../../src/geometry/stats';
import { bandVerdict, fillTemplate, REFERENCES, type BandRef } from '../../src/config/reference-bands';
import { tiltFromGravity } from '../../src/capture/sensors';

describe('2D angles (image pixels, y down)', () => {
  it('interior angle at the middle point', () => {
    expect(angle3({ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 })).toBeCloseTo(90);
    expect(angle3({ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 0, y: 20 })).toBeCloseTo(180);
    expect(angle3({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 10 })).toBeCloseTo(45);
  });

  it('knee flexion example: 180 - inside angle', () => {
    // hip above-left, knee, ankle below: 60° inside angle -> 120° flexion
    const knee = { x: 0, y: 0 };
    const ankle = { x: 0, y: 100 };
    const hip = { x: Math.sin((60 * Math.PI) / 180) * 100, y: Math.cos((60 * Math.PI) / 180) * 100 };
    expect(180 - angle3(hip, knee, ankle)).toBeCloseTo(120);
  });

  it('angle between vectors', () => {
    expect(angleBetween({ x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
    expect(angleBetween({ x: 1, y: 0 }, { x: -1, y: 0 })).toBeCloseTo(180);
  });

  it('line against vertical: positive toward image right', () => {
    expect(angleFromVertical({ x: 0, y: 0 }, { x: 0, y: -10 })).toBeCloseTo(0);
    expect(angleFromVertical({ x: 0, y: 0 }, { x: 10, y: -10 })).toBeCloseTo(45);
    expect(angleFromVertical({ x: 0, y: 0 }, { x: -10, y: -10 })).toBeCloseTo(-45);
  });

  it('line against horizontal: positive when the end point is lower', () => {
    expect(angleFromHorizontal({ x: 0, y: 0 }, { x: 10, y: 10 })).toBeCloseTo(45);
    expect(angleFromHorizontal({ x: 0, y: 0 }, { x: -10, y: -10 })).toBeCloseTo(-45);
    expect(angleFromHorizontal({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(0);
  });

  it('forward sign follows facing direction', () => {
    expect(towardFacing(10, 'right')).toBe(10);
    expect(towardFacing(10, 'left')).toBe(-10);
  });
});

describe('stats', () => {
  it('median / percentile / std', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(percentile([0, 10], 50)).toBe(5);
    expect(percentile([1, 2, 3, 4, 5], 100)).toBe(5);
    expect(stdDev([2, 2, 2])).toBe(0);
  });
});

describe('reference bands (config)', () => {
  it('has the brief bands', () => {
    const k = REFERENCES.kneeFlexion as BandRef;
    expect([k.min, k.max]).toEqual([134, 150]);
    expect(bandVerdict(128, k)).toBe('below');
    expect(bandVerdict(140, k)).toBe('within');
    expect(bandVerdict(151, k)).toBe('above');
    expect(REFERENCES.squatDepth.type).toBe('passFail');
    expect(REFERENCES.torsoLean.type).toBe('readingOnly');
  });
  it('fills interpretation templates', () => {
    expect(fillTemplate('Torso leaned {value}° forward', { value: 34 })).toBe('Torso leaned 34° forward');
  });
});

describe('phone tilt from gravity', () => {
  const g = 9.81;
  it('upright phone is level', () => {
    const t = tiltFromGravity(0, g, 0);
    expect(t.rollDeg).toBeCloseTo(0);
    expect(t.pitchDeg).toBeCloseTo(0);
  });
  it('20° roll, same magnitude whatever the platform sign convention', () => {
    const r = (20 * Math.PI) / 180;
    expect(Math.abs(tiltFromGravity(g * Math.sin(r), g * Math.cos(r), 0).rollDeg)).toBeCloseTo(20);
    expect(Math.abs(tiltFromGravity(-g * Math.sin(r), -g * Math.cos(r), 0).rollDeg)).toBeCloseTo(20);
  });
  it('pitch toward the participant', () => {
    const p = (10 * Math.PI) / 180;
    expect(Math.abs(tiltFromGravity(0, g * Math.cos(p), g * Math.sin(p)).pitchDeg)).toBeCloseTo(10);
  });
});

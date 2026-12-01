// Pure 2D geometry in image pixel space (x right, y DOWN), matching how Kinovea measures on a frame.
import type { Point } from '../types/pose';

const DEG = 180 / Math.PI;

export function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function mean(points: Point[]): Point {
  const n = points.length;
  return {
    x: points.reduce((s, p) => s + p.x, 0) / n,
    y: points.reduce((s, p) => s + p.y, 0) / n,
  };
}

/** Interior angle at b formed by a-b-c, in degrees 0..180. */
export function angle3(a: Point, b: Point, c: Point): number {
  const v1x = a.x - b.x, v1y = a.y - b.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const cross = v1x * v2y - v1y * v2x;
  const dot = v1x * v2x + v1y * v2y;
  return Math.abs(Math.atan2(cross, dot)) * DEG;
}

/** Unsigned angle between two vectors (degrees 0..180). */
export function angleBetween(v1: Point, v2: Point): number {
  const cross = v1.x * v2.y - v1.y * v2.x;
  const dot = v1.x * v2.x + v1.y * v2.y;
  return Math.abs(Math.atan2(cross, dot)) * DEG;
}

/**
 * Signed angle of the line from -> to, measured from the UPWARD image vertical.
 * Positive when the line leans toward image-right. Range -180..180.
 * (Image y points down, so "up" is -y.)
 */
export function angleFromVertical(from: Point, to: Point): number {
  const dx = to.x - from.x;
  const up = from.y - to.y;
  return Math.atan2(dx, up) * DEG;
}

/**
 * Signed angle of the line from -> to against the horizontal, in degrees -90..90.
 * Positive when `to` is BELOW `from` in the image (larger y).
 */
export function angleFromHorizontal(from: Point, to: Point): number {
  const dx = Math.abs(to.x - from.x);
  const down = to.y - from.y;
  return Math.atan2(down, dx) * DEG;
}

/** Converts an image-right-positive value to a forward-positive value given the facing direction. */
export function towardFacing(value: number, facing: 'left' | 'right'): number {
  return facing === 'right' ? value : -value;
}

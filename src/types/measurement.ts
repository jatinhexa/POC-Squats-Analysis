import type { Point, View } from './pose';
import type { MeasurementId } from '../config/measurement-spec';

/** Colours follow the reference sheet: red = angles, teal = offsets, white dashed = reference lines. */
export type ShapeColor = 'angle' | 'offset' | 'ref';

/** Overlay drawn on the measured frame (pixel coordinates). Pure data; rendered in results/annotate.ts. */
export type Shape =
  | { type: 'segment'; a: Point; b: Point; color: ShapeColor; dashed?: boolean }
  | { type: 'arc'; center: Point; from: Point; to: Point; color: ShapeColor }
  | { type: 'point'; p: Point; color: ShapeColor }
  /** anchor 'end' draws the label to the LEFT of the point (default: to the right) */
  | { type: 'label'; p: Point; text: string; color: ShapeColor; anchor?: 'start' | 'end' };

export interface Reading {
  id: MeasurementId;
  view: View;
  /** Primary numeric value (degrees or %), null when it could not be measured */
  value: number | null;
  unit: 'deg' | 'percent' | 'event';
  /** Reported text, e.g. "8° below horizontal", "Right, 6% of stance width", "No lift visible" */
  display: string;
  /** Measured frame (index in the analysed track), its media time and video frame number */
  frameIdx: number | null;
  tMs: number | null;
  frameNo: number | null;
  /** Baseline frame used for "change from standing" readings */
  baselineFrameIdx?: number;
  /** Extra values for CSV / interpretation (e.g. left/right) */
  extra: Record<string, number | string>;
  confidence: 'ok' | 'low';
  notes: string[];
  overlay: Shape[];
}

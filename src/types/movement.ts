import type { Landmark, Point } from './pose';
import type { Side } from '../pose/landmark-ids';

export type Phase = 'standing-start' | 'descent' | 'ascent' | 'standing-end';

export interface Rep {
  /** Last standing frame before the descent */
  startIdx: number;
  /** Lowest hip frame (the "bottom") */
  bottomIdx: number;
  /** First frame back at standing, or null if the recording ended before the return */
  endIdx: number | null;
  /** Max hip drop as a fraction of leg length */
  depth: number;
}

export interface BaselineValues {
  /** Per-landmark medians over the baseline window (pixels) */
  landmarks: Landmark[];
  hipMid: Point;
  legLength: number;
  shoulderWidth: number;
  /** Distance between the two foot centres (meaningful in the front view) */
  stanceWidth: number;
}

export interface Baseline {
  startIdx: number;
  endIdx: number;
  durationMs: number;
  values: BaselineValues;
}

export type MovementFlag =
  | 'no-person'
  | 'no-baseline'
  | 'baseline-between-reps'
  | 'no-rep'
  | 'multiple-reps'
  | 'incomplete-rep'
  | 'short-standing-end'
  | 'low-visibility-at-bottom'
  | 'long-gaps';

export interface Movement {
  /** Hip drop per frame (fraction of leg length; 0 = standing, positive = lower); NaN when unknown */
  hipDrop: number[];
  legLength: number;
  baseline: Baseline | null;
  reps: Rep[];
  /** The analysed rep (first complete rep, else the first rep) */
  rep: Rep | null;
  /** Bottom frame index of the analysed rep */
  bottomIdx: number | null;
  /** Phase per frame (null outside detection) */
  phases: (Phase | null)[];
  /** Side view: side nearest the camera */
  side?: Side;
  /** Side view: direction the participant faces in the image */
  facing?: 'left' | 'right';
  /** Standing time after the rep ended, ms */
  standingEndMs: number;
  flags: MovementFlag[];
}

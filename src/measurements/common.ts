// Shared helpers for the measurement functions (pure).
import type { Landmark, PoseTrack } from '../types/pose';
import type { Movement } from '../types/movement';
import type { Reading } from '../types/measurement';
import type { MeasurementId } from '../config/measurement-spec';
import { MEASUREMENTS, MEASUREMENT_PARAMS } from '../config/measurement-spec';

export interface MeasureContext {
  track: PoseTrack;
  movement: Movement;
  /** Nominal fps of the recording, for frame numbers */
  fps: number;
}

export const round = (v: number) => Math.round(v);

export function frameNumber(ctx: MeasureContext, idx: number): number {
  return Math.round((ctx.track.frames[idx].tMs / 1000) * ctx.fps);
}

/** Frame indices of the analysed rep (start..end, or to the last frame if it never ended). */
export function repRange(ctx: MeasureContext): number[] {
  const rep = ctx.movement.rep;
  if (!rep) return [];
  const end = rep.endIdx ?? ctx.track.frames.length - 1;
  const out: number[] = [];
  for (let i = rep.startIdx; i <= end; i++) if (ctx.track.frames[i]?.landmarks) out.push(i);
  return out;
}

/** True when any of the landmarks is interpolated, flagged or below the visibility limit. */
export function weak(l: Landmark[], idx: number[]): boolean {
  return idx.some((k) => l[k].flag !== undefined || l[k].v < MEASUREMENT_PARAMS.lowConfidenceVisibility);
}

export function unit(id: MeasurementId): Reading['unit'] {
  return MEASUREMENTS.find((m) => m.id === id)!.unit;
}

export function viewOf(id: MeasurementId): Reading['view'] {
  return MEASUREMENTS.find((m) => m.id === id)!.view;
}

/** A reading that could not be measured, with the reason. */
export function notMeasured(id: MeasurementId, reason: string): Reading {
  return {
    id,
    view: viewOf(id),
    value: null,
    unit: unit(id),
    display: 'Not measured',
    frameIdx: null,
    tMs: null,
    frameNo: null,
    extra: {},
    confidence: 'low',
    notes: [reason],
    overlay: [],
  };
}

/** Builds a reading at a frame, adding low-confidence notes from the movement analysis. */
export function reading(
  ctx: MeasureContext,
  id: MeasurementId,
  frameIdx: number,
  value: number,
  display: string,
  parts: Pick<Reading, 'overlay'> & Partial<Pick<Reading, 'extra' | 'baselineFrameIdx' | 'notes'>> & { usedLandmarks: number[]; needsBaseline?: boolean },
): Reading {
  const notes = [...(parts.notes ?? [])];
  const l = ctx.track.frames[frameIdx].landmarks!;
  let low = weak(l, parts.usedLandmarks);
  if (low) notes.push('Some body points on this frame were unclear or estimated');
  if (parts.needsBaseline && !ctx.movement.baseline) {
    low = true;
    notes.push('No still standing start: the first frame was used as standing');
  }
  if (parts.needsBaseline && ctx.movement.flags.includes('baseline-between-reps')) {
    notes.push('Standing reference taken between reps (the clip has no still start)');
  }
  if (ctx.movement.flags.includes('incomplete-rep')) {
    low = true;
    notes.push('Recording ended before the participant was standing again');
  }
  return {
    id,
    view: viewOf(id),
    value,
    unit: unit(id),
    display,
    frameIdx,
    tMs: ctx.track.frames[frameIdx].tMs,
    frameNo: frameNumber(ctx, frameIdx),
    baselineFrameIdx: parts.baselineFrameIdx,
    extra: parts.extra ?? {},
    confidence: low ? 'low' : 'ok',
    notes,
    overlay: parts.overlay,
  };
}

/** Baseline landmarks (medians), or the first frame with a person when no baseline was found. */
export function baselineLandmarks(ctx: MeasureContext): { l: Landmark[]; idx: number } | null {
  const b = ctx.movement.baseline;
  if (b) return { l: b.values.landmarks, idx: Math.round((b.startIdx + b.endIdx) / 2) };
  const i = ctx.track.frames.findIndex((f) => f.landmarks);
  return i >= 0 ? { l: ctx.track.frames[i].landmarks!, idx: i } : null;
}

/** Index of the max of f over the given frames. */
export function argMax(frames: number[], f: (i: number) => number): { idx: number; value: number } | null {
  let best: { idx: number; value: number } | null = null;
  for (const i of frames) {
    const v = f(i);
    if (Number.isFinite(v) && (!best || v > best.value)) best = { idx: i, value: v };
  }
  return best;
}

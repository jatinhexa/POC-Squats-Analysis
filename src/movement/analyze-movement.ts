// PoseTrack -> Movement: leg length, baseline, reps, bottom, phases, side/facing, flags (pure).
import type { PoseTrack } from '../types/pose';
import type { Movement, MovementFlag, Rep } from '../types/movement';
import { MOVEMENT_CONFIG } from '../config/movement';
import { percentile } from '../geometry/stats';
import { missingParts } from './visibility';
import { hipDropSeries, hipYSeries, legLength, speedSeries } from './signals';
import { findBaseline } from './baseline';
import { detectReps, labelPhases } from './phases';
import { chooseSide, facingDirection } from './side-and-facing';

export interface AnalyzeMovementOptions {
  config?: typeof MOVEMENT_CONFIG;
  /** From fillGaps(): number of long gaps on required landmarks */
  longGapCount?: number;
}

export function analyzeMovement(track: PoseTrack, opts: AnalyzeMovementOptions = {}): Movement {
  const cfg = opts.config ?? MOVEMENT_CONFIG;
  const frames = track.frames;
  const n = frames.length;
  const flags: MovementFlag[] = [];
  const tMs = frames.map((f) => f.tMs);
  const empty: Movement = {
    hipDrop: new Array(n).fill(NaN),
    legLength: NaN,
    baseline: null,
    reps: [],
    rep: null,
    bottomIdx: null,
    phases: new Array(n).fill(null),
    standingEndMs: 0,
    flags: ['no-person'],
  };
  if (!frames.some((f) => f.landmarks)) return empty;

  const leg = legLength(frames, cfg.legLengthPercentile);
  const hipY = hipYSeries(track);
  const th = { armDrop: cfg.repArmDrop, endDrop: cfg.repEndDrop, endRecovered: cfg.repEndRecovered };

  // Pass 1: reference = highest hip position (standing tall), to locate the first rep.
  const topY = percentile(hipY.filter(Number.isFinite), 5);
  const drop0 = hipDropSeries(hipY, topY, leg);
  const reps0 = detectReps(drop0, th);
  const speed0 = speedSeries(drop0, tMs);
  const bOpts = {
    standingMaxDrop: cfg.standingMaxDrop,
    standingMaxSpeed: cfg.standingMaxSpeed,
    minMs: cfg.baselineMinMs,
    maxMs: cfg.baselineMaxMs,
    legLength: leg,
  };
  let baseline = findBaseline(frames, drop0, speed0, reps0.length ? reps0[0].startIdx + 1 : n, bOpts);

  // No still start (e.g. a clip of several reps that begins mid-movement): use the standing moment
  // between two reps as the reference, and measure the rep that follows it.
  let betweenReps = false;
  if (!baseline && reps0.length > 1) {
    for (let k = 0; k < reps0.length - 1 && !baseline; k++) {
      const end = reps0[k].endIdx;
      if (end === null) break;
      baseline = findBaseline(frames, drop0, speed0, reps0[k + 1].startIdx + 1, { ...bOpts, minMs: cfg.betweenRepsBaselineMinMs }, end);
    }
    betweenReps = !!baseline;
  }

  // Pass 2: re-reference to the baseline hip height when we have one.
  const hipDrop = baseline ? hipDropSeries(hipY, baseline.values.hipMid.y, leg) : drop0;
  const reps = baseline ? detectReps(hipDrop, th) : reps0;

  if (!baseline) flags.push('no-baseline');
  if (betweenReps) flags.push('baseline-between-reps');
  if (reps.length === 0) flags.push('no-rep');
  if (reps.length > 1) flags.push('multiple-reps');

  // The analysed rep: the first complete rep that starts after the standing reference.
  const afterBase = baseline ? reps.filter((r) => r.startIdx >= baseline!.startIdx) : reps;
  const rep: Rep | null =
    afterBase.find((r) => r.endIdx !== null) ?? afterBase[0] ?? reps.find((r) => r.endIdx !== null) ?? reps[0] ?? null;
  if (rep && rep.endIdx === null) flags.push('incomplete-rep');

  const standingEndMs = rep && rep.endIdx !== null ? frames[n - 1].tMs - frames[rep.endIdx].tMs : 0;

  if (rep) {
    const b = frames[rep.bottomIdx].landmarks;
    const weak = !b || missingParts(b, track.view, cfg.minVisibility).length > 0;
    if (weak) flags.push('low-visibility-at-bottom');
  }
  if ((opts.longGapCount ?? 0) > 0) flags.push('long-gaps');

  const movement: Movement = {
    hipDrop,
    legLength: leg,
    baseline,
    reps,
    rep,
    bottomIdx: rep ? rep.bottomIdx : null,
    phases: labelPhases(n, rep),
    standingEndMs,
    flags,
  };

  if (track.view === 'side') {
    const ref = baseline ? frames.slice(baseline.startIdx, baseline.endIdx + 1) : frames;
    movement.side = chooseSide(ref);
    const refLms = baseline?.values.landmarks ?? frames.find((f) => f.landmarks)!.landmarks!;
    movement.facing = facingDirection(refLms, movement.side);
  }
  return movement;
}

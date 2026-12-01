// Post-recording quality check on the live (lite-model) track (Module 6). Pure.
// Catches problems that happen DURING the rep, which the pre-recording framing check cannot see.
import type { PoseTrack, View } from '../types/pose';
import type { CheckItem, QualityResult } from '../types/attempt';
import type { Movement } from '../types/movement';
import { QUALITY_CONFIG } from '../config/quality';
import { FRAMING_CONFIG } from '../config/framing';
import { MOVEMENT_CONFIG } from '../config/movement';
import { fillGaps } from '../pose/gaps';
import { missingParts, visiblePoints } from '../movement/visibility';
import { analyzeMovement } from '../movement/analyze-movement';
import { classifyView } from '../movement/side-and-facing';

export interface QualityInput {
  liveTrack: PoseTrack;
  view: View;
  /** Max acceleration std-dev during recording; null when no sensor */
  motionMaxStd: number | null;
}

export interface QualityOutput {
  quality: QualityResult;
  movement: Movement;
}

const fmt = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export function runQualityCheck(input: QualityInput, q = QUALITY_CONFIG): QualityOutput {
  const { liveTrack: track, view } = input;
  const frames = track.frames;
  const W = track.width, H = track.height;
  const mX = FRAMING_CONFIG.edgeMargin * W * 0.5; // half the framing margin: small drift is fine
  const mY = FRAMING_CONFIG.edgeMargin * H * 0.5;

  const gaps = fillGaps(track, MOVEMENT_CONFIG.minVisibility, MOVEMENT_CONFIG.maxGapFrames);
  const movement = analyzeMovement(gaps.track, { longGapCount: gaps.longGapCount });
  const checks: CheckItem[] = [];
  const add = (id: string, label: string, ok: boolean | null, okMsg: string, badMsg: string) =>
    checks.push({ id, label, status: ok === null ? 'unknown' : ok ? 'pass' : 'fail', message: ok === false ? badMsg : okMsg, blocking: true });

  if (frames.length === 0) {
    add('frames', 'Recording', false, '', 'No frames were analysed during recording');
    return { quality: { verdict: 'fail', checks }, movement };
  }

  // Full body visible and inside the frame for the whole rep
  let bad = 0;
  let firstBad: { t: number; what: string } | null = null;
  for (const f of frames) {
    const l = f.landmarks;
    let what: string | null = null;
    if (!l) what = 'the participant';
    else {
      const minVis = FRAMING_CONFIG.minVisibility * 0.8;
      const missing = missingParts(l, view, minVis);
      const out = visiblePoints(l, view, minVis).some((p) => p.x < mX || p.x > W - mX || p.y < mY || p.y > H - mY);
      if (missing.length) what = `the ${missing[0].label}`;
      else if (out) what = 'part of the body at the frame edge';
    }
    if (what) {
      bad++;
      firstBad ??= { t: f.tMs, what };
    }
  }
  const badFrac = bad / frames.length;
  const bottomOk = !movement.flags.includes('low-visibility-at-bottom');
  add('body', 'Full body throughout', badFrac <= q.maxBadFrameFraction && bottomOk,
    'Whole body visible during the rep',
    !bottomOk ? 'Body not clearly visible at the bottom of the squat' : `Lost ${firstBad?.what} at ${fmt(firstBad?.t ?? 0)}`);

  // Exactly the expected number of reps
  const nReps = movement.reps.length;
  add('reps', q.expectedReps === 1 ? 'Exactly one rep' : `Exactly ${q.expectedReps} reps`, nReps === q.expectedReps,
    `${nReps} rep detected`, nReps === 0 ? 'No squat detected' : `${nReps} reps detected: record ${q.expectedReps} only`);

  // Standing start (baseline)
  const b = movement.baseline;
  // A reference taken between reps doesn't count: the recording must start standing still.
  add('start', 'Standing start', !!b && b.durationMs >= q.minBaselineMs && !movement.flags.includes('baseline-between-reps'),
    'Still standing start found', 'Stand still for a moment before squatting');

  // Standing end
  const endOk = !!movement.rep && movement.rep.endIdx !== null && movement.standingEndMs >= q.minStandingEndMs;
  add('end', 'Standing end', movement.rep ? endOk : null,
    'Back to standing at the end', 'Recording ended before the participant was standing again');

  // Correct view
  const views = frames.filter((f) => f.landmarks).map((f) => classifyView(f.landmarks!, FRAMING_CONFIG.sideMaxWidthRatio, FRAMING_CONFIG.frontMinWidthRatio).view);
  const correct = views.length ? views.filter((v) => v === view).length / views.length : 0;
  add('view', view === 'side' ? 'Side-on throughout' : 'Facing the camera throughout', correct >= q.minCorrectViewFraction,
    'Correct view', view === 'side' ? 'Participant was not side-on for much of the rep' : 'Participant was not facing the camera for much of the rep');

  // One person
  const multi = frames.filter((f) => f.poseCount > 1).length / frames.length;
  add('person', 'Only the participant', multi <= q.maxMultiPersonFraction, 'One person in frame', 'Someone else entered the frame');

  // Phone stayed still
  const m = input.motionMaxStd;
  add('still', 'Phone stayed still', m === null ? null : m <= q.maxMotionStd, m === null ? 'No motion sensor' : 'Phone did not move', 'The phone moved during recording');

  const verdict: QualityResult['verdict'] = checks.some((c) => c.status === 'fail')
    ? 'fail'
    : checks.some((c) => c.status !== 'pass')
      ? 'warn'
      : 'pass';
  return { quality: { verdict, checks }, movement };
}

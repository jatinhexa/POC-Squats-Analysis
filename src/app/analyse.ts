// Kept attempt -> ViewAnalysis (Module 7 orchestration): full-model pass on the rep window, clean-up, movement.
import type { Attempt, ViewAnalysis } from '../types/attempt';
import { MOVEMENT_CONFIG } from '../config/movement';
import { analyzeVideo } from '../pose/analyze-video';
import { cleanTrack } from '../pose/clean-track';
import { analyzeMovement } from '../movement/analyze-movement';

/** Time window to analyse, from the live track: baseline start (minus a little) to rep end + padding. */
export function analysisWindow(attempt: Attempt, paddingMs = MOVEMENT_CONFIG.analysisPaddingMs): [number, number] | undefined {
  const { clean } = cleanTrack(attempt.liveTrack);
  const m = analyzeMovement(clean);
  const f = clean.frames;
  if (!m.rep || f.length === 0) return undefined; // analyse the whole clip
  const startT = m.baseline ? f[m.baseline.startIdx].tMs - 300 : f[m.rep.startIdx].tMs - 1500;
  const endT = m.rep.endIdx !== null ? f[m.rep.endIdx].tMs + paddingMs : attempt.durationMs;
  // Live-track times are measured from recorder start, which is within a few tens of ms of media time 0.
  return [Math.max(0, startT), Math.min(attempt.durationMs, endT)];
}

export async function analyseAttempt(
  attempt: Attempt,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ViewAnalysis> {
  const res = await analyzeVideo(attempt.blob, {
    view: attempt.view,
    model: MOVEMENT_CONFIG.analysisModel,
    fps: attempt.camera.fps,
    windowMs: analysisWindow(attempt),
    onProgress,
    signal,
  });
  const { clean, longGapCount } = cleanTrack(res.track);
  const movement = analyzeMovement(clean, { longGapCount });
  return {
    attemptId: attempt.id,
    view: attempt.view,
    raw: res.track,
    clean,
    movement,
    model: MOVEMENT_CONFIG.analysisModel,
    delegate: res.delegate,
    elapsedMs: res.elapsedMs,
    analysedAt: Date.now(),
  };
}

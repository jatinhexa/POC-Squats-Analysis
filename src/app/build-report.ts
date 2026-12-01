// Modules 8-10 orchestration: measurements on both analysed views -> evaluated, combined report ->
// annotated + raw frame image per measurement. Saved with the assessment so the report opens instantly.
import type { Assessment, Attempt } from '../types/attempt';
import type { View } from '../types/pose';
import type { ReportImages, ViewMeta } from '../types/report';
import type { MeasureContext } from '../measurements/common';
import { getAttempt, saveAssessment } from '../storage/assessments';
import { measureAll, combineReport, REPORT_VERSION } from '../results/combine';
import { renderReadingImages } from '../results/annotate';
import { disposeVideo, grabCanvas, loadVideo, seekFrame } from '../pose/frame-stepper';

/** True when every kept view is analysed and the saved report is missing or out of date. */
export function needsReport(a: Assessment): boolean {
  const kept = (['side', 'front'] as View[]).filter((v) => a.kept[v]);
  const allAnalysed = kept.length > 0 && kept.every((v) => !!a.analysis[v]);
  return allAnalysed && (!a.report || a.report.version !== REPORT_VERSION || !a.reportImages);
}

export async function buildReport(a: Assessment, onProgress?: (done: number, total: number) => void): Promise<Assessment> {
  const attempts: Partial<Record<View, Attempt>> = {};
  const ctx: Partial<Record<View, MeasureContext>> = {};
  const views: { side?: ViewMeta; front?: ViewMeta } = {};

  for (const v of ['side', 'front'] as View[]) {
    const an = a.analysis[v];
    const at = a.kept[v] ? await getAttempt(a.kept[v]!) : undefined;
    if (!an || !at) continue;
    attempts[v] = at;
    const fps = at.camera.fps > 0 ? at.camera.fps : 30;
    ctx[v] = { track: an.clean, movement: an.movement, fps };
    views[v] = {
      attemptId: at.id,
      attemptNo: at.n,
      fps,
      width: an.clean.width,
      height: an.clean.height,
      model: an.model,
      delegate: an.delegate,
      frames: an.clean.frames.length,
      flags: an.movement.flags,
      measuredSide: an.movement.side,
      qualityVerdict: at.source === 'uploaded' ? 'not checked (uploaded file)' : at.quality.verdict,
    };
  }

  const readings = measureAll(ctx.side ?? null, ctx.front ?? null);
  const report = combineReport({
    participantCode: a.participantCode,
    assessmentDate: a.createdAt,
    readings,
    views,
    // Front-only (uploaded) report: the summary cards show the front readings.
    keyFindings: !ctx.side && ctx.front ? ['pelvisShift', 'kneeTracking', 'wristHeight'] : undefined,
  });

  // Frame images: one video load per view, then seek to each measured frame.
  const images: ReportImages = {};
  const todo = readings.filter((r) => r.frameIdx !== null);
  let done = 0;
  for (const v of ['side', 'front'] as View[]) {
    const at = attempts[v];
    const c = ctx[v];
    const mine = todo.filter((r) => r.view === v);
    if (!at || !c || mine.length === 0) continue;
    const { video, url } = await loadVideo(at.blob);
    try {
      for (const r of mine) {
        await seekFrame(video, r.tMs! / 1000);
        const frame = grabCanvas(video);
        images[r.id] = await renderReadingImages(frame, r, c.track.frames[r.frameIdx!].landmarks);
        onProgress?.(++done, todo.length);
      }
    } finally {
      disposeVideo(video, url);
    }
  }

  a.report = report;
  a.reportImages = images;
  await saveAssessment(a);
  return a;
}

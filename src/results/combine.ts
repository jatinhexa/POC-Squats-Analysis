// Module 10: run all 10 measurements on both views and combine them into one report model (pure).
import type { Reading } from '../types/measurement';
import type { AssessmentReport, EvaluatedReading, ViewMeta } from '../types/report';
import type { MeasurementId } from '../config/measurement-spec';
import { MEASUREMENTS } from '../config/measurement-spec';
import { FINDING_TEXT, REPORT_CONFIG } from '../config/report';
import { fillTemplate } from '../config/reference-bands';
import { measureSide } from '../measurements/side';
import { measureFront } from '../measurements/front';
import { notMeasured, type MeasureContext } from '../measurements/common';
import { evaluateReading, templateValues } from './evaluate';

/** Bump when measurements or frame images change: saved reports then rebuild automatically. */
export const REPORT_VERSION = 4;

/** All 10 readings in report order. A missing view gives "not measured" readings for its measurements. */
export function measureAll(side: MeasureContext | null, front: MeasureContext | null): Reading[] {
  const got = new Map<MeasurementId, Reading>();
  for (const r of side ? measureSide(side) : []) got.set(r.id, r);
  for (const r of front ? measureFront(front) : []) got.set(r.id, r);
  return REPORT_CONFIG.order.map((id) => {
    const view = MEASUREMENTS.find((m) => m.id === id)!.view;
    return got.get(id) ?? notMeasured(id, `No ${view} view analysed`);
  });
}

/** Keys into FINDING_TEXT for everything worth mentioning, most important first. */
export function findingKeys(readings: EvaluatedReading[]): { key: string; reading: EvaluatedReading }[] {
  const n = REPORT_CONFIG.notable;
  const out: { key: string; reading: EvaluatedReading }[] = [];
  // 1) outside band / failed rules
  for (const r of readings) {
    if (r.verdict === 'below' || r.verdict === 'above') out.push({ key: `${r.id}:${r.verdict}`, reading: r });
    if (r.verdict === 'fail') out.push({ key: `${r.id}:fail`, reading: r });
  }
  // 2) notable reading-only values
  for (const r of readings) {
    if (r.verdict !== 'reading' || r.value === null) continue;
    const v = r.value;
    const notable =
      (r.id === 'pelvisShift' && v >= n.pelvisShiftPct) ||
      (r.id === 'kneeTracking' && v >= n.kneeInwardPct) ||
      (r.id === 'wristHeight' && Math.abs(v) >= n.wristHeightPct) ||
      (r.id === 'armDrift' && v >= n.armDriftDeg) ||
      (r.id === 'torsoLean' && v >= n.torsoLeanDeg);
    if (notable) out.push({ key: `${r.id}:notable`, reading: r });
  }
  return out.filter((f) => FINDING_TEXT[f.key]);
}

export function combineReport(args: {
  participantCode: string;
  assessmentDate: number;
  readings: Reading[];
  views: { side?: ViewMeta; front?: ViewMeta };
  /** Override the summary cards (e.g. a front-only test report shows the 3 front readings) */
  keyFindings?: MeasurementId[];
}): AssessmentReport {
  const evaluated = args.readings.map(evaluateReading);

  // Placeholder score: share of banded / pass-fail readings that are within band or passed.
  const scored = evaluated.filter((r) => ['below', 'within', 'above', 'pass', 'fail'].includes(r.verdict));
  const ok = scored.filter((r) => r.verdict === 'within' || r.verdict === 'pass').length;
  const score = { value: scored.length ? Math.round((100 * ok) / scored.length) : null, ok, scored: scored.length, note: REPORT_CONFIG.score.note };

  const findings = findingKeys(evaluated);
  const used = findings.length ? findings : [{ key: 'none', reading: null as EvaluatedReading | null }];
  const standOut = used.slice(0, REPORT_CONFIG.maxStandOut).map((f) =>
    fillTemplate(FINDING_TEXT[f.key].standOut, f.reading ? templateValues(f.reading) : {}),
  );
  const recommendations = [...new Set(used.map((f) => FINDING_TEXT[f.key].recommendation))].slice(0, 3);
  const exercises = [...new Set(used.flatMap((f) => FINDING_TEXT[f.key].exercises))].slice(0, 4);

  const dataNotes: string[] = [];
  for (const r of evaluated) {
    if (r.verdict === 'not-measured') dataNotes.push(`${r.name}: not measured (${r.notes[0] ?? 'no data'}).`);
    else if (r.confidence === 'low') dataNotes.push(`${r.name}: low confidence. ${r.notes.filter((x) => !/^Change from|^Largest change|^Positive =|^Frame shown/.test(x)).join('; ')}.`);
  }
  for (const [v, m] of Object.entries(args.views)) {
    if (m && (m.qualityVerdict === 'warn' || m.qualityVerdict === 'fail')) dataNotes.push(`The kept ${v} recording had quality-check warnings.`);
  }

  return {
    version: REPORT_VERSION,
    createdAt: Date.now(),
    participantCode: args.participantCode,
    assessmentDate: args.assessmentDate,
    readings: evaluated,
    keyFindings: args.keyFindings ?? REPORT_CONFIG.keyFindings,
    score,
    standOut,
    recommendations,
    exercises,
    dataNotes,
    views: args.views,
  };
}

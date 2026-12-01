// Small pure formatting helpers shared by the report screen, PDF and CSV.
import type { AssessmentReport, EvaluatedReading } from '../types/report';

/** mm:ss.mmm */
export function fmtStamp(ms: number): string {
  const s = ms / 1000;
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${(s - m * 60).toFixed(3).padStart(6, '0')}`;
}

export function fmtDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** e.g. "Side view · Attempt 2 · 00:02.300 · frame 69" */
export function whereText(r: EvaluatedReading, report: AssessmentReport): string {
  const v = report.views[r.view];
  const parts = [r.view === 'side' ? 'Side view' : 'Front view'];
  if (v) parts.push(`Attempt ${v.attemptNo}`);
  if (r.tMs !== null) parts.push(fmtStamp(r.tMs));
  if (r.frameNo !== null) parts.push(`frame ${r.frameNo}`);
  return parts.join(' · ');
}

/** Tone for a verdict pill. */
export function verdictTone(r: EvaluatedReading): 'good' | 'bad' | 'neutral' | 'missing' {
  if (r.verdict === 'within' || r.verdict === 'pass') return 'good';
  if (r.verdict === 'below' || r.verdict === 'above' || r.verdict === 'fail') return 'bad';
  if (r.verdict === 'not-measured') return 'missing';
  return 'neutral';
}

/** Short note for the "other measurements" table, like the sample report. */
export function tableNote(r: EvaluatedReading): string {
  switch (r.id) {
    case 'trunkThighFlexion': return '2D estimate of hip flexion';
    case 'ankleDorsiflexion': return 'Change from standing';
    case 'squatDepth': return 'Thigh angle at the bottom';
    case 'armDrift': return 'Change from standing';
    case 'heelLift': return 'Visible heel only';
    case 'pelvisShift': return 'Largest change, % of stance width';
    case 'kneeTracking': return 'Offsets as % of stance width';
    case 'wristHeight': return 'Difference as % of shoulder width';
    case 'torsoLean': return 'Angle from vertical at the bottom';
    case 'kneeFlexion': return 'Highest in the rep';
    default: return r.reportedAs;
  }
}

/** File-name stem: P012_20261130-1405 */
export function fileStem(report: AssessmentReport): string {
  const d = new Date(report.assessmentDate);
  const p = (n: number) => String(n).padStart(2, '0');
  const code = report.participantCode.replace(/[^\w-]+/g, '_') || 'P';
  return `${code}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

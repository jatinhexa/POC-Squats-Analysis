// Module 12: readings as CSV (pure). One row per measurement; the first columns match
// validation/kinovea/template.csv so the reviewer's sheet lines up with the app's.
import type { AssessmentReport } from '../types/report';
import { fmtStamp } from './format';

const COLUMNS = [
  'clip', 'view', 'measurement', 'timestamp_ms', 'frame', 'app_value', 'unit', 'reported_as', 'verdict', 'reference',
  'confidence', 'time', 'measurement_no', 'measurement_name', 'details', 'interpretation', 'notes', 'participant', 'assessment_date',
];

function cell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const num = (v: number | null, digits = 1) => (v === null || !Number.isFinite(v) ? '' : v.toFixed(digits));

export function reportToCsv(report: AssessmentReport, clipNames: { side?: string; front?: string }): string {
  const rows = report.readings.map((r) => {
    const details = Object.entries(r.extra)
      .map(([k, v]) => `${k}=${typeof v === 'number' ? v.toFixed(1) : v}`)
      .join('; ');
    return [
      clipNames[r.view] ?? '',
      r.view,
      r.id,
      num(r.tMs, 0),
      r.frameNo ?? '',
      num(r.value),
      r.unit === 'deg' ? 'deg' : r.unit === 'percent' ? 'percent' : 'event',
      r.display,
      r.verdictLabel,
      r.reference,
      r.confidence,
      r.tMs === null ? '' : fmtStamp(r.tMs),
      r.n,
      r.name,
      details,
      r.interpretation,
      r.notes.join(' | '),
      report.participantCode,
      new Date(report.assessmentDate).toISOString(),
    ].map(cell).join(',');
  });
  return [COLUMNS.join(','), ...rows].join('\r\n') + '\r\n';
}

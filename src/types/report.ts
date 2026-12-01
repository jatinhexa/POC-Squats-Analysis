import type { MeasurementId } from '../config/measurement-spec';
import type { Reading } from './measurement';

export type Verdict = 'below' | 'within' | 'above' | 'pass' | 'fail' | 'reading' | 'not-measured';

export interface EvaluatedReading extends Reading {
  n: number;
  name: string;
  howMeasured: string;
  reportedAs: string;
  /** e.g. "134–150°", "Pass if thigh goes below horizontal", "Reading only" */
  reference: string;
  verdict: Verdict;
  /** e.g. "Below band", "Pass", "Reading only" */
  verdictLabel: string;
  /** One-line interpretation in plain English */
  interpretation: string;
}

export interface ViewMeta {
  attemptId: string;
  attemptNo: number;
  fps: number;
  width: number;
  height: number;
  model: string;
  delegate: string;
  frames: number;
  flags: string[];
  measuredSide?: string;
  qualityVerdict: string;
}

export interface AssessmentReport {
  version: number;
  createdAt: number;
  participantCode: string;
  assessmentDate: number;
  readings: EvaluatedReading[];
  keyFindings: MeasurementId[];
  score: { value: number | null; ok: number; scored: number; note: string };
  standOut: string[];
  recommendations: string[];
  exercises: string[];
  dataNotes: string[];
  views: { side?: ViewMeta; front?: ViewMeta };
}

/** Annotated (lines drawn) and raw frame images per measurement, JPEG. */
export type ReportImages = Partial<Record<MeasurementId, { annotated: Blob; raw: Blob }>>;

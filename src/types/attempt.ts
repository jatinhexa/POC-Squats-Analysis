import type { PoseTrack, View } from './pose';
import type { CameraSettings } from '../capture/camera';
import type { Movement } from './movement';
import type { AssessmentReport, ReportImages } from './report';

export type CheckStatus = 'pass' | 'fail' | 'warn' | 'unknown';

export interface CheckItem {
  id: string;
  label: string;
  status: CheckStatus;
  /** Plain-language reason / instruction */
  message: string;
  blocking: boolean;
}

/** Setup values captured when recording started (explains bad results later). */
export interface SetupSnapshot {
  checks: CheckItem[];
  rollDeg: number | null;
  pitchDeg: number | null;
  camera: CameraSettings;
  userAgent: string;
}

export interface QualityResult {
  verdict: 'pass' | 'warn' | 'fail';
  checks: CheckItem[];
}

export interface Attempt {
  id: string;
  assessmentId: string;
  view: View;
  /** 1-based attempt number within the view */
  n: number;
  blob: Blob;
  mimeType: string;
  recordedAt: number;
  durationMs: number;
  camera: CameraSettings;
  setup: SetupSnapshot;
  /** Lite-model landmarks captured live during recording */
  liveTrack: PoseTrack;
  /** Phone motion: max acceleration std-dev during recording (m/s²), null if no sensor */
  motionMaxStd: number | null;
  quality: QualityResult;
  thumbnail?: Blob;
  /** 'uploaded' = an existing video file picked for testing (no setup or quality checks) */
  source?: 'recorded' | 'uploaded';
  /** Original file name of an uploaded video */
  fileName?: string;
}

export interface ViewAnalysis {
  attemptId: string;
  view: View;
  /** Raw full-model track (pixels, real media timestamps) */
  raw: PoseTrack;
  /** Gap-filled and smoothed track used for measurements */
  clean: PoseTrack;
  movement: Movement;
  model: string;
  delegate: 'GPU' | 'CPU';
  elapsedMs: number;
  analysedAt: number;
}

/** Participant details captured when an assessment is started. Name is required; the rest are optional. */
export interface ParticipantInfo {
  name: string;
  age?: number;
  sex?: 'male' | 'female' | 'other';
  heightCm?: number;
  weightKg?: number;
}

export interface Assessment {
  id: string;
  /** Label used across the UI and downloads. Set to the participant's name when given. */
  participantCode: string;
  /** Full participant details (name required) collected at the start screen. */
  participant?: ParticipantInfo;
  createdAt: number;
  status: 'capturing' | 'analysed' | 'discarded';
  /** How the videos were obtained (default: recorded in the app) */
  source?: 'recorded' | 'uploaded';
  kept: Partial<Record<View, string>>;
  analysis: Partial<Record<View, ViewAnalysis>>;
  /** Modules 10-11: combined report and its frame images (built after analysis) */
  report?: AssessmentReport;
  reportImages?: ReportImages;
}

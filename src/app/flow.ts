// The assessment state machine (Module 4). Pure: screens render the state and send events;
// side effects (camera, storage) happen in the screens / App, never here.
import type { View } from '../types/pose';

export type Step =
  | 'home'
  | 'setup'
  | 'permissions'
  | 'capture' // live framing -> countdown -> recording (one screen, shares the camera preview)
  | 'review'
  | 'turn' // between side and front: participant turns 90°, phone stays put
  | 'upload' // testing: pick existing side/front video files instead of recording
  | 'analysing'
  | 'results';

export interface FlowState {
  step: Step;
  view: View;
  assessmentId: string | null;
  /** Attempt shown on the review screen */
  reviewAttemptId: string | null;
}

export type FlowEvent =
  | { type: 'START'; assessmentId: string }
  | { type: 'UPLOAD_START'; assessmentId: string }
  | { type: 'UPLOAD_DONE' }
  | { type: 'SETUP_DONE' }
  | { type: 'PERMISSIONS_OK' }
  | { type: 'RECORDED'; attemptId: string }
  | { type: 'REVIEW'; attemptId: string }
  | { type: 'RETRY' }
  | { type: 'KEPT' }
  | { type: 'TURN_DONE' }
  | { type: 'ANALYSED' }
  | { type: 'BACK' }
  | { type: 'OPEN_RESULTS'; assessmentId: string }
  | { type: 'RESUME'; state: FlowState }
  | { type: 'HOME' };

export const INITIAL: FlowState = { step: 'home', view: 'side', assessmentId: null, reviewAttemptId: null };

export function flowReducer(s: FlowState, e: FlowEvent): FlowState {
  switch (e.type) {
    case 'START':
      return { step: 'setup', view: 'side', assessmentId: e.assessmentId, reviewAttemptId: null };
    case 'UPLOAD_START':
      return { step: 'upload', view: 'side', assessmentId: e.assessmentId, reviewAttemptId: null };
    case 'UPLOAD_DONE':
      return s.step === 'upload' ? { ...s, step: 'analysing' } : s;
    case 'SETUP_DONE':
      return s.step === 'setup' ? { ...s, step: 'permissions' } : s;
    case 'PERMISSIONS_OK':
      return s.step === 'permissions' ? { ...s, step: 'capture' } : s;
    case 'RECORDED':
    case 'REVIEW':
      return s.assessmentId ? { ...s, step: 'review', reviewAttemptId: e.attemptId } : s;
    case 'RETRY':
      return s.step === 'review' ? { ...s, step: 'capture', reviewAttemptId: null } : s;
    case 'KEPT':
      if (s.step !== 'review') return s;
      return s.view === 'side'
        ? { ...s, step: 'turn', view: 'front', reviewAttemptId: null }
        : { ...s, step: 'analysing', reviewAttemptId: null };
    case 'TURN_DONE':
      return s.step === 'turn' ? { ...s, step: 'capture' } : s;
    case 'ANALYSED':
      return s.step === 'analysing' ? { ...s, step: 'results' } : s;
    case 'OPEN_RESULTS':
      return { step: 'results', view: 'front', assessmentId: e.assessmentId, reviewAttemptId: null };
    case 'BACK':
      return back(s);
    case 'RESUME':
      return e.state;
    case 'HOME':
      return INITIAL;
  }
}

function back(s: FlowState): FlowState {
  switch (s.step) {
    case 'setup':
    case 'upload':
      return INITIAL;
    case 'permissions':
      return { ...s, step: 'setup' };
    case 'capture':
      // Front capture goes back to the side view's review choice via the turn screen.
      return s.view === 'front' ? { ...s, step: 'turn' } : { ...s, step: 'setup' };
    case 'review':
      return { ...s, step: 'capture', reviewAttemptId: null };
    case 'turn':
      // Back to choosing the side attempt.
      return { ...s, step: 'capture', view: 'side' };
    case 'results':
      return INITIAL;
    default:
      return s;
  }
}

/** Steps that are safe to restore after a reload (camera steps restart at the permission step). */
export function resumable(s: FlowState): FlowState {
  if (!s.assessmentId) return INITIAL;
  if (s.step === 'capture') return { ...s, step: 'permissions' };
  if (s.step === 'review' && !s.reviewAttemptId) return { ...s, step: 'permissions' };
  return s;
}

const KEY = 'squat-poc-flow';

export function saveFlow(s: FlowState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export function loadFlow(): FlowState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as FlowState) : null;
  } catch {
    return null;
  }
}

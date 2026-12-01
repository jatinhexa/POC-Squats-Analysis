import type { Assessment, Attempt, ParticipantInfo } from '../types/attempt';
import type { View } from '../types/pose';
import { del, get, getAll, getAllByIndex, put, STORE_ASSESSMENTS, STORE_ATTEMPTS } from './db';

export function newId(prefix: string): string {
  const rnd = (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).slice(0, 8);
  return `${prefix}_${Date.now().toString(36)}_${rnd}`;
}

export async function createAssessment(participantCode: string, participant?: ParticipantInfo): Promise<Assessment> {
  const name = participant?.name?.trim();
  const a: Assessment = {
    id: newId('as'),
    participantCode: name || participantCode.trim() || 'P',
    participant: name ? { ...participant, name } : undefined,
    createdAt: Date.now(),
    status: 'capturing',
    kept: {},
    analysis: {},
  };
  await put(STORE_ASSESSMENTS, a);
  return a;
}

export const getAssessment = (id: string) => get<Assessment>(STORE_ASSESSMENTS, id);
export const saveAssessment = (a: Assessment) => put(STORE_ASSESSMENTS, a);

export async function listAssessments(): Promise<Assessment[]> {
  const all = await getAll<Assessment>(STORE_ASSESSMENTS);
  return all.filter((a) => a.status !== 'discarded').sort((a, b) => b.createdAt - a.createdAt);
}

export const MAX_ATTEMPTS_PER_VIEW = 5;

export async function listAttempts(assessmentId: string, view?: View): Promise<Attempt[]> {
  const all = await getAllByIndex<Attempt>(STORE_ATTEMPTS, 'assessmentId', assessmentId);
  return all.filter((x) => !view || x.view === view).sort((a, b) => a.n - b.n);
}

export const getAttempt = (id: string) => get<Attempt>(STORE_ATTEMPTS, id);

export async function saveAttempt(attempt: Attempt): Promise<void> {
  await put(STORE_ATTEMPTS, attempt);
  // Keep at most MAX_ATTEMPTS_PER_VIEW: drop the oldest unkept attempt.
  const assessment = await getAssessment(attempt.assessmentId);
  const attempts = await listAttempts(attempt.assessmentId, attempt.view);
  const keptId = assessment?.kept[attempt.view];
  const extra = attempts.length - MAX_ATTEMPTS_PER_VIEW;
  if (extra > 0) {
    const removable = attempts.filter((x) => x.id !== keptId && x.id !== attempt.id).slice(0, extra);
    for (const x of removable) await del(STORE_ATTEMPTS, x.id);
  }
}

export async function nextAttemptNumber(assessmentId: string, view: View): Promise<number> {
  const attempts = await listAttempts(assessmentId, view);
  return attempts.reduce((m, a) => Math.max(m, a.n), 0) + 1;
}

export async function keepAttempt(assessmentId: string, view: View, attemptId: string): Promise<Assessment> {
  const a = await getAssessment(assessmentId);
  if (!a) throw new Error('Assessment not found');
  a.kept[view] = attemptId;
  delete a.analysis[view]; // kept attempt changed: old analysis and report no longer valid
  delete a.report;
  delete a.reportImages;
  if (a.status === 'analysed') a.status = 'capturing';
  await saveAssessment(a);
  return a;
}

/** Deletes attempts that were not kept (call when the assessment is finished). */
export async function pruneUnkeptAttempts(assessmentId: string): Promise<void> {
  const a = await getAssessment(assessmentId);
  if (!a) return;
  const keep = new Set(Object.values(a.kept));
  for (const x of await listAttempts(assessmentId)) if (!keep.has(x.id)) await del(STORE_ATTEMPTS, x.id);
}

export async function discardAssessment(assessmentId: string): Promise<void> {
  for (const x of await listAttempts(assessmentId)) await del(STORE_ATTEMPTS, x.id);
  await del(STORE_ASSESSMENTS, assessmentId);
}

/** File name for downloads, e.g. P012_20261130-1405_side_attempt2.mp4 */
export function attemptFileName(participantCode: string, attempt: Attempt): string {
  const d = new Date(attempt.recordedAt);
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  const m = attempt.mimeType;
  const ext = m.includes('mp4') ? 'mp4' : m.includes('quicktime') ? 'mov' : m.includes('webm') ? 'webm'
    : (attempt.fileName?.split('.').pop()?.toLowerCase() || 'mp4');
  const code = participantCode.replace(/[^\w-]+/g, '_') || 'P';
  return `${code}_${stamp}_${attempt.view}_attempt${attempt.n}.${ext}`;
}

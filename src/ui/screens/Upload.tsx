// Testing option: analyse existing side / front video files with the full pipeline and report.
// Uploaded videos skip the live setup checks and the post-recording quality check, and are marked as such.
import { useState } from 'preact/hooks';
import type { View } from '../../types/pose';
import type { Attempt } from '../../types/attempt';
import { readVideoInfo, type VideoInfo } from '../../pose/video-info';
import { getAssessment, keepAttempt, newId, saveAssessment, saveAttempt } from '../../storage/assessments';
import { Header, Icon } from '../components/kit';

interface Picked {
  file: File;
  info: VideoInfo | null;
  error: string | null;
}

const VIEW_LABEL: Record<View, string> = { side: 'Side view', front: 'Front view' };
const VIEW_HINT: Record<View, string> = {
  side: 'Participant side-on to the camera',
  front: 'Participant facing the camera',
};

const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`;

export function Upload(props: { assessmentId: string; onDone: () => void; onBack: () => void }) {
  const [picked, setPicked] = useState<Partial<Record<View, Picked>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(view: View, file: File | null) {
    setError(null);
    if (!file) {
      setPicked((p) => ({ ...p, [view]: undefined }));
      return;
    }
    setPicked((p) => ({ ...p, [view]: { file, info: null, error: null } }));
    try {
      const info = await readVideoInfo(file);
      setPicked((p) => (p[view]?.file === file ? { ...p, [view]: { file, info, error: null } } : p));
    } catch {
      setPicked((p) => (p[view]?.file === file
        ? { ...p, [view]: { file, info: null, error: 'This video could not be opened in this browser (try MP4 / H.264).' } }
        : p));
    }
  }

  const ready = (['side', 'front'] as View[]).some((v) => picked[v]?.info) &&
    !(['side', 'front'] as View[]).some((v) => picked[v] && !picked[v]!.info);

  async function analyse() {
    setBusy(true);
    setError(null);
    try {
      for (const view of ['side', 'front'] as View[]) {
        const p = picked[view];
        if (!p?.info) continue;
        const attempt: Attempt = {
          id: newId('at'),
          assessmentId: props.assessmentId,
          view,
          n: 1,
          blob: p.file,
          mimeType: p.file.type || 'video/mp4',
          recordedAt: p.file.lastModified || Date.now(),
          durationMs: p.info.durationMs,
          camera: { width: p.info.width, height: p.info.height, fps: p.info.fps },
          setup: { checks: [], rollDeg: null, pitchDeg: null, camera: { width: p.info.width, height: p.info.height, fps: p.info.fps }, userAgent: navigator.userAgent },
          liveTrack: { view, width: p.info.width, height: p.info.height, source: 'live', model: 'none', frames: [] },
          motionMaxStd: null,
          quality: {
            verdict: 'warn',
            checks: [{ id: 'upload', label: 'Uploaded video', status: 'warn', blocking: false,
              message: 'Not recorded in the app: setup and quality checks were not run' }],
          },
          source: 'uploaded',
          fileName: p.file.name,
        };
        await saveAttempt(attempt);
        await keepAttempt(props.assessmentId, view, attempt.id);
      }
      const a = await getAssessment(props.assessmentId);
      if (a) {
        a.source = 'uploaded';
        await saveAssessment(a);
      }
      props.onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <>
      <main class="screen">
        <Header onBack={props.onBack} title="Analyse uploaded videos" sub="For testing with existing recordings" />
        <p class="muted">Pick a side-view video, a front-view video, or both. You get the same analysis and full report. Uploaded videos skip the setup and quality checks, and the report says so.</p>
        <div class="note"><span style={{ color: 'var(--accent)' }}><Icon name="info" /></span>Best results: one squat that starts and ends standing still, arms overhead, whole body and heels in view.</div>

        {(['side', 'front'] as View[]).map((view) => {
          const p = picked[view];
          return (
            <div class="card" key={view}>
              <div>
                <h2 style={{ fontSize: 18 }}>{VIEW_LABEL[view]}</h2>
                <p class="muted small">{VIEW_HINT[view]}</p>
              </div>
              <label class="btn block" style={{ cursor: 'pointer', marginBottom: 0, color: 'var(--text)', fontSize: 15 }}>
                <Icon name="upload" size={18} /> {p ? 'Choose a different video' : 'Choose video'}
                <input id={`file-${view}`} type="file" accept="video/*" style={{ display: 'none' }} disabled={busy}
                  onChange={(e) => pick(view, (e.target as HTMLInputElement).files?.[0] ?? null)} />
              </label>
              {p && (
                <div class="row small" style={{ alignItems: 'flex-start' }}>
                  <span class={`dot ${p.error ? 'fail' : p.info ? 'pass' : 'unknown'}`} style={{ marginTop: 6 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{p.file.name}</div>
                    <div class="muted">
                      {p.error ?? (p.info
                        ? `${p.info.width}×${p.info.height} · ${p.info.fps.toFixed(2).replace(/\.00$/, '')} fps${p.info.fpsSource === 'estimate' ? ' (estimated)' : ''} · ${(p.info.durationMs / 1000).toFixed(1)} s · ${mb(p.file.size)}`
                        : 'Reading video…')}
                    </div>
                  </div>
                  <button class="btn small" disabled={busy} onClick={() => pick(view, null)} aria-label={`Remove ${view} video`}>Remove</button>
                </div>
              )}
            </div>
          );
        })}

        {error && <p class="error">{error}</p>}
        <div class="bottom">
          <button class="btn primary block" disabled={!ready || busy} onClick={analyse}>
            {busy ? 'Saving…' : 'Analyse and build report'}
          </button>
        </div>
      </main>
    </>
  );
}

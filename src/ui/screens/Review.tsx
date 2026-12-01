// Preview + quality results, retry, choose any attempt to keep, download the original (Module 6).
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Assessment, Attempt } from '../../types/attempt';
import type { View } from '../../types/pose';
import { attemptFileName, getAssessment, keepAttempt, listAttempts } from '../../storage/assessments';
import { QualityBadges, downloadBlob } from '../components/common';
import { Header, Icon } from '../components/kit';

interface Props {
  assessmentId: string;
  view: View;
  attemptId: string;
  onSelect: (attemptId: string) => void;
  onRetry: () => void;
  onKept: () => void;
  onBack: () => void;
}

function useObjectUrl(blob: Blob | undefined): string | undefined {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

const DOT = { pass: 'pass', warn: 'warn', fail: 'fail' } as const;

function Thumb({ a, active, kept, onClick }: { a: Attempt; active: boolean; kept: boolean; onClick: () => void }) {
  const url = useObjectUrl(a.thumbnail);
  return (
    <button class={`attempt ${active ? 'active' : ''}`} onClick={onClick} aria-label={`Attempt ${a.n}${kept ? ', kept' : ''}`} aria-pressed={active}>
      {url ? <img src={url} alt="" /> : <span class="ph" />}
      <span class="row" style={{ gap: 5 }}><span class={`dot ${DOT[a.quality.verdict]}`} />#{a.n}{kept ? ' ✓' : ''}</span>
    </button>
  );
}

export function Review({ assessmentId, view, attemptId, onSelect, onRetry, onKept, onBack }: Props) {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void listAttempts(assessmentId, view).then(setAttempts);
    void getAssessment(assessmentId).then((a) => setAssessment(a ?? null));
  }, [assessmentId, view, attemptId]);

  const attempt = attempts.find((a) => a.id === attemptId);
  const videoUrl = useObjectUrl(attempt?.blob);
  const keptId = assessment?.kept[view];

  async function keep() {
    if (!attempt) return;
    if (attempt.quality.verdict === 'fail' &&
      !confirm('This recording failed the quality check, so some measurements may be wrong or missing. Keep it anyway?')) return;
    setBusy(true);
    await keepAttempt(assessmentId, view, attempt.id);
    onKept();
  }

  return (
    <main class="screen" style={{ gap: 16 }}>
      <Header onBack={onBack} step={view === 'side' ? 1 : 2} partial={0.7} />
      {!attempt ? (
        <p class="muted">Loading…</p>
      ) : (
        <>
          <div class="row" style={{ alignItems: 'baseline' }}>
            <h1 style={{ fontSize: 24 }}>{view === 'side' ? 'Side' : 'Front'} view · attempt {attempt.n}</h1>
            <span class="spacer" />
            <span class="small muted num">{(attempt.durationMs / 1000).toFixed(1)} s</span>
          </div>
          <video class="player" src={videoUrl} controls playsInline muted />
          <QualityBadges quality={attempt.quality} />
          {attempts.length > 1 && (
            <div class="stack" style={{ gap: 8 }}>
              <span class="eyebrow">Attempts</span>
              <div class="attempts">
                {attempts.map((a) => (
                  <Thumb key={a.id} a={a} active={a.id === attemptId} kept={a.id === keptId} onClick={() => onSelect(a.id)} />
                ))}
              </div>
            </div>
          )}
          <div class="bottom">
            <div class="actions">
              <button class="btn" disabled={busy} onClick={onRetry}><Icon name="retry" size={18} /> Retry</button>
              <button class="btn primary" disabled={busy} onClick={keep}>
                {view === 'side' ? 'Keep · front next' : 'Keep · analyse'} <Icon name="arrow" size={18} />
              </button>
            </div>
            <button class="link-btn" style={{ alignSelf: 'center' }} onClick={() => downloadBlob(attempt.blob, attemptFileName(assessment?.participantCode ?? 'P', attempt))}>
              Download this original video
            </button>
            <span class="tiny muted" style={{ textAlign: 'center' }}>{attempt.camera.width}×{attempt.camera.height} · {Math.round(attempt.camera.fps)} fps · {attempt.mimeType.split(';')[0]}</span>
          </div>
        </>
      )}
    </main>
  );
}

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { CheckItem, QualityResult } from '../../types/attempt';
import { Header, Icon, Ring } from './kit';

/** Simple header with back button and title (kept for screens without a step tracker). */
export function TopBar(props: { title: string; onBack?: () => void; right?: ComponentChildren }) {
  return <Header onBack={props.onBack} title={props.title} right={props.right} />;
}

export function CheckList(props: { checks: CheckItem[] }) {
  return (
    <ul class="checklist">
      {props.checks.map((c) => (
        <li key={c.id}>
          <span class={`dot ${c.status}`} />
          <div>
            <div class="lbl">{c.label}{!c.blocking ? <span class="muted small"> · advice only</span> : null}</div>
            <div class="msg">{c.message}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

const VERDICT_TEXT = { pass: 'Good recording', warn: 'Check the warnings', fail: 'Problems found' } as const;

/** Quality summary: ring with passed checks, verdict, first problem; full list on demand. */
export function QualityBadges(props: { quality: QualityResult }) {
  const q = props.quality;
  const [open, setOpen] = useState(q.verdict === 'fail');
  const passed = q.checks.filter((c) => c.status === 'pass').length;
  const total = q.checks.length || 1;
  const first = q.checks.find((c) => c.status === 'fail') ?? q.checks.find((c) => c.status !== 'pass');
  const color = q.verdict === 'pass' ? 'var(--accent)' : q.verdict === 'warn' ? 'var(--warn)' : 'var(--bad)';
  const summary = q.verdict === 'pass' ? 'One rep · standing start and end · body in view' : first?.message ?? '';
  return (
    <div class="card flat">
      <div class="row" style={{ gap: 14 }}>
        <Ring value={passed / total} size={56} stroke={6} color={color} label={`${passed} of ${total} checks passed`}>
          <b class="num" style={{ fontSize: 15 }}>{passed}/{total}</b>
        </Ring>
        <div class="grow">
          <h3>{VERDICT_TEXT[q.verdict]}</h3>
          <div class="small muted">{summary}</div>
        </div>
      </div>
      <button class="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? 'Hide checks' : 'Show all checks'}
      </button>
      {open && <CheckList checks={q.checks} />}
    </div>
  );
}

export function ProgressBar(props: { value: number }) {
  return (
    <div class="progress" role="progressbar" aria-valuenow={Math.round(props.value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${Math.round(props.value * 100)}%` }} />
    </div>
  );
}

export function LevelBubble(props: { rollDeg: number | null; maxRoll: number }) {
  if (props.rollDeg === null) {
    return <div class="level"><span class="eyebrow">Level</span><span class="small muted">No sensor</span></div>;
  }
  const r = props.rollDeg;
  const ok = Math.abs(r) <= props.maxRoll;
  const pos = 50 + Math.max(-45, Math.min(45, r * 4.5));
  return (
    <div class="level" aria-label={`Phone tilt ${r.toFixed(1)} degrees`}>
      <span class="eyebrow">Level</span>
      <div class="level-track">
        <div class="level-bubble" style={{ left: `${pos}%`, background: ok ? 'var(--accent)' : 'var(--warn)' }} />
      </div>
      <span class="num" style={{ fontSize: 14, fontWeight: 600 }}>{r >= 0 ? '+' : ''}{r.toFixed(1)}°</span>
    </div>
  );
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fmtTime = (ms: number) => {
  const s = ms / 1000;
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${(s - m * 60).toFixed(3).padStart(6, '0')}`;
};

export { Icon };

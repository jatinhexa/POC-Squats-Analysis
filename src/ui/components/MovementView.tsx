// Shows Module 7 output for one view: summary, key frames with skeleton, hip-drop chart with phases.
// Shared by the Report screen ("movement detection details") and the dev debug page.
import { useEffect, useState } from 'preact/hooks';
import type { PoseTrack } from '../../types/pose';
import type { Movement, MovementFlag } from '../../types/movement';
import { frameAt } from '../../pose/frame-stepper';
import { annotateFrame } from '../draw';
import { fmtTime } from './common';

const FLAG_TEXT: Record<MovementFlag, string> = {
  'no-person': 'No person detected',
  'no-baseline': 'No still standing start found',
  'baseline-between-reps': 'No still start: standing reference taken between reps, next rep measured',
  'no-rep': 'No squat found',
  'multiple-reps': 'More than one rep found (first complete rep used)',
  'incomplete-rep': 'Recording ended before standing again',
  'short-standing-end': 'Short standing end',
  'low-visibility-at-bottom': 'Body not clearly visible at the bottom',
  'long-gaps': 'Some landmarks missing for several frames',
};

export function frameNo(track: PoseTrack, idx: number, fps: number): number {
  return Math.round((track.frames[idx].tMs / 1000) * fps);
}

/**
 * Hip height over time (down = lower). Blue band: standing reference; green band: the measured rep;
 * red line: lowest point. Optional white cursor (current video time) and tap-to-seek.
 */
export function MovementChart({ track, movement, cursorMs, onSeek }: { track: PoseTrack; movement: Movement; cursorMs?: number; onSeek?: (tMs: number) => void }) {
  const f = track.frames;
  if (f.length < 2) return null;
  const W = 600, H = 140, P = 6;
  const t0 = f[0].tMs, t1 = f[f.length - 1].tMs;
  const maxD = Math.max(0.3, ...movement.hipDrop.filter(Number.isFinite));
  const x = (t: number) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (d: number) => P + (Math.max(0, d) / maxD) * (H - 2 * P); // drop goes DOWN like the hip
  const pts = f.map((fr, i) => (Number.isFinite(movement.hipDrop[i]) ? `${x(fr.tMs).toFixed(1)},${y(movement.hipDrop[i]).toFixed(1)}` : null)).filter(Boolean);
  const b = movement.baseline;
  const rep = movement.rep;
  const seek = (e: MouseEvent) => {
    if (!onSeek) return;
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, ((e.clientX - r.left) / r.width * W - P) / (W - 2 * P)));
    onSeek(t0 + frac * (t1 - t0));
  };
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Hip height over time"
      onClick={seek} style={onSeek ? { cursor: 'pointer' } : undefined}>
      <rect x="0" y="0" width={W} height={H} fill="var(--surface-2)" />
      {b && <rect x={x(f[b.startIdx].tMs)} y="0" width={Math.max(2, x(f[b.endIdx].tMs) - x(f[b.startIdx].tMs))} height={H} fill="rgba(108,184,255,.18)" />}
      {rep && <rect x={x(f[rep.startIdx].tMs)} y="0" width={Math.max(2, x(f[rep.endIdx ?? f.length - 1].tMs) - x(f[rep.startIdx].tMs))} height={H} fill="rgba(61,242,160,.12)" />}
      <polyline points={pts.join(' ')} fill="none" stroke="var(--text)" stroke-width="2" vector-effect="non-scaling-stroke" />
      {rep && <line x1={x(f[rep.bottomIdx].tMs)} x2={x(f[rep.bottomIdx].tMs)} y1="0" y2={H} stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" />}
      {cursorMs !== undefined && cursorMs >= t0 && cursorMs <= t1 && (
        <line x1={x(cursorMs)} x2={x(cursorMs)} y1="0" y2={H} stroke="#16A06A" stroke-width="2.5" vector-effect="non-scaling-stroke" />
      )}
    </svg>
  );
}

function KeyFrame({ blob, track, idx, caption }: { blob?: Blob; track: PoseTrack; idx: number; caption: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!blob) return;
    frameAt(blob, track.frames[idx].tMs)
      .then((c) => {
        const a = annotateFrame(c, track.frames[idx].landmarks);
        if (alive) setSrc(a.toDataURL('image/jpeg', 0.8));
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [blob, track, idx]);
  return (
    <figure>
      {src ? <img src={src} alt={caption} /> : <div class="card muted small">Loading frame…</div>}
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

interface Props {
  title: string;
  track: PoseTrack;
  movement: Movement;
  fps: number;
  blob?: Blob;
  meta?: string;
}

export function MovementView({ title, track, movement, fps, blob, meta }: Props) {
  const f = track.frames;
  const b = movement.baseline;
  const rep = movement.rep;
  const at = (i: number) => `${fmtTime(f[i].tMs)} · frame ${frameNo(track, i, fps)}`;
  const baseIdx = b ? Math.round((b.startIdx + b.endIdx) / 2) : null;
  return (
    <div class="card stack">
      <div class="row"><h2 style={{ margin: 0 }}>{title}</h2><span class="spacer" />
        <span class={`badge ${movement.flags.length === 0 ? 'pass' : rep && b ? 'warn' : 'fail'}`}>
          {movement.flags.length === 0 ? 'Clean' : `${movement.flags.length} note${movement.flags.length > 1 ? 's' : ''}`}
        </span>
      </div>
      <dl class="kv">
        <dt>Frames analysed</dt><dd>{f.length} ({track.width}×{track.height})</dd>
        {meta && (<><dt>Model</dt><dd>{meta}</dd></>)}
        {movement.side && (<><dt>Measured side</dt><dd>{movement.side} (facing image {movement.facing})</dd></>)}
        <dt>Standing baseline</dt><dd>{b ? `${fmtTime(f[b.startIdx].tMs)} – ${fmtTime(f[b.endIdx].tMs)} (${Math.round(b.durationMs)} ms)` : 'not found'}</dd>
        <dt>Reps found</dt><dd>{movement.reps.length}</dd>
        {rep && (<><dt>Descent starts</dt><dd>{at(rep.startIdx)}</dd></>)}
        {rep && (<><dt>Bottom</dt><dd>{at(rep.bottomIdx)} · hip drop {(rep.depth * 100).toFixed(0)}% of leg</dd></>)}
        {rep && (<><dt>Back standing</dt><dd>{rep.endIdx !== null ? at(rep.endIdx) : '—'}</dd></>)}
        {b && (<><dt>Stance width</dt><dd>{b.values.stanceWidth.toFixed(0)} px</dd></>)}
        {b && (<><dt>Shoulder width</dt><dd>{b.values.shoulderWidth.toFixed(0)} px</dd></>)}
      </dl>
      {movement.flags.length > 0 && (
        <ul class="checklist">
          {movement.flags.map((fl) => <li key={fl}><span class="dot warn" /><div class="msg">{FLAG_TEXT[fl]}</div></li>)}
        </ul>
      )}
      <div>
        <MovementChart track={track} movement={movement} />
        <p class="muted small" style={{ marginTop: 4 }}>Hip height over time (down = lower). Blue: standing baseline · green: rep · orange: bottom.</p>
      </div>
      {blob && (baseIdx !== null || rep) && (
        <div class="frames">
          {baseIdx !== null && <KeyFrame blob={blob} track={track} idx={baseIdx} caption={`Standing baseline · ${at(baseIdx)}`} />}
          {rep && <KeyFrame blob={blob} track={track} idx={rep.bottomIdx} caption={`Bottom · ${at(rep.bottomIdx)}`} />}
        </div>
      )}
    </div>
  );
}

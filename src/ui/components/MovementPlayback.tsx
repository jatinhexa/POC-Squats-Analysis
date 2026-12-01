// The participant's video playing with the white skeleton drawn on every analysed frame, plus the
// hip-height chart with a cursor that follows the video (tap the chart to jump).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { PoseTrack } from '../../types/pose';
import type { Movement, Phase } from '../../types/movement';
import { drawSkeleton } from '../draw';
import { MovementChart } from './MovementView';
import { fmtTime } from './common';
import { Icon } from './kit';

type VideoWithRvfc = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
  cancelVideoFrameCallback?: (h: number) => void;
};

const PHASE_TEXT: Record<Phase, string> = {
  'standing-start': 'Standing',
  descent: 'Going down',
  ascent: 'Coming up',
  'standing-end': 'Standing again',
};

/** Index of the analysed frame nearest to tMs, or -1 if none within half a frame interval (+ slack). */
export function nearestFrame(track: PoseTrack, tMs: number): number {
  const f = track.frames;
  if (f.length === 0) return -1;
  let lo = 0, hi = f.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (f[mid].tMs < tMs) lo = mid + 1;
    else hi = mid;
  }
  let best = lo;
  if (lo > 0 && Math.abs(f[lo - 1].tMs - tMs) < Math.abs(f[lo].tMs - tMs)) best = lo - 1;
  const step = f.length > 1 ? (f[f.length - 1].tMs - f[0].tMs) / (f.length - 1) : 40;
  return Math.abs(f[best].tMs - tMs) <= step * 0.75 + 5 ? best : -1;
}

export function MovementPlayback({ blob, track, movement, fps }: { blob: Blob; track: PoseTrack; movement: Movement; fps: number }) {
  const videoRef = useRef<VideoWithRvfc>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const [tMs, setTMs] = useState(0);
  const [durMs, setDurMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [idx, setIdx] = useState(-1);

  function draw(mediaMs: number) {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c || !v.videoWidth) return;
    if (c.width !== v.videoWidth || c.height !== v.videoHeight) {
      c.width = v.videoWidth;
      c.height = v.videoHeight;
    }
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    const i = nearestFrame(track, mediaMs);
    const l = i >= 0 ? track.frames[i].landmarks : null;
    if (l) drawSkeleton(ctx, l);
    setIdx(i);
    setTMs(mediaMs);
  }

  // Redraw on every presented frame while playing, and after seeks.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    let handle = 0;
    let alive = true;
    const onFrame = (_: number, meta: { mediaTime: number }) => {
      if (!alive) return;
      draw(meta.mediaTime * 1000);
      handle = v.requestVideoFrameCallback!(onFrame);
    };
    if (v.requestVideoFrameCallback) handle = v.requestVideoFrameCallback(onFrame);
    const onSeeked = () => draw(v.currentTime * 1000);
    const onTime = () => { if (!v.requestVideoFrameCallback) draw(v.currentTime * 1000); };
    const onMeta = () => {
      setDurMs(Number.isFinite(v.duration) ? v.duration * 1000 : 0);
      // Start on the lowest point, where the movement is easiest to see.
      const start = movement.bottomIdx !== null ? track.frames[movement.bottomIdx].tMs : track.frames[0]?.tMs ?? 0;
      v.currentTime = start / 1000;
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    v.addEventListener('seeked', onSeeked);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('ended', onPause);
    return () => {
      alive = false;
      if (handle && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(handle);
      v.removeEventListener('seeked', onSeeked);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('loadedmetadata', onMeta);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('ended', onPause);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, track]);

  const seek = (ms: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = Math.max(0, ms) / 1000;
  };
  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play(); else v.pause();
  };
  const b = movement.baseline;
  const rep = movement.rep;
  const phase = idx >= 0 ? movement.phases[idx] : null;
  const frameNo = Math.round((tMs / 1000) * fps);

  return (
    <div class="stack" style={{ gap: 10 }}>
      <div class="playback" style={{ aspectRatio: `${track.width || 9} / ${track.height || 16}` }}>
        <video ref={videoRef} src={url} playsInline muted preload="auto" />
        <canvas ref={canvasRef} aria-hidden="true" />
        {idx < 0 && durMs > 0 && <span class="pb-note">Outside the analysed part</span>}
      </div>

      <div class="row" style={{ gap: 12 }}>
        <button class="icon-btn" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg> : <Icon name="play" fill size={18} />}
        </button>
        <input type="range" aria-label="Video position" min={0} max={Math.max(1, Math.round(durMs))} step={1} value={Math.round(tMs)}
          onInput={(e) => seek(+(e.target as HTMLInputElement).value)} style={{ flex: 1, accentColor: 'var(--accent)' }} />
      </div>
      <div class="row wrap small" style={{ gap: 8 }}>
        <span class="num">{fmtTime(tMs)}</span>
        <span class="muted">· frame {frameNo}</span>
        {phase && <span class="chip neutral">{PHASE_TEXT[phase]}</span>}
        <span class="spacer" />
        {b && <button class="btn small" onClick={() => seek(track.frames[b.startIdx].tMs)}>Standing</button>}
        {rep && <button class="btn small" onClick={() => seek(track.frames[rep.bottomIdx].tMs)}>Lowest point</button>}
      </div>

      <MovementChart track={track} movement={movement} cursorMs={tMs} onSeek={seek} />
      <div class="row wrap tiny muted" style={{ gap: 12 }}>
        <span><span class="dot" style={{ background: 'var(--info)' }} /> Standing reference</span>
        <span><span class="dot good" /> Measured rep</span>
        <span><span class="dot bad" /> Lowest point</span>
        <span>Line = hip height (down = lower) · tap to jump</span>
      </div>
    </div>
  );
}

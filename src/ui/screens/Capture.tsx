// Live framing -> countdown -> recording -> quality check -> saved attempt (Modules 5 + 6).
import { useEffect, useRef, useState } from 'preact/hooks';
import type { View } from '../../types/pose';
import type { PoseFrame } from '../../types/pose';
import type { CheckItem, SetupSnapshot } from '../../types/attempt';
import { FRAMING_CONFIG } from '../../config/framing';
import { QUALITY_CONFIG } from '../../config/quality';
import { MOVEMENT_CONFIG } from '../../config/movement';
import { getCameraSession, listCameras, openCamera, type CameraSession } from '../../capture/camera';
import { MotionMonitor } from '../../capture/sensors';
import { LivePoseLoop, measureLighting, type LiveResult } from '../../capture/live-pose';
import { bodyBox, CheckDebouncer, ReadyTracker, runFramingChecks, type Lighting } from '../../capture/framing-checks';
import { ClipRecorder } from '../../capture/recorder';
import { AutoStopDetector } from '../../capture/auto-stop';
import { runQualityCheck } from '../../capture/quality-check';
import { beep, isVoiceEnabled, say, sayThrottled, setVoiceEnabled } from '../../capture/voice';
import { getLiveLandmarker } from '../../pose/landmarker';
import { newId, nextAttemptNumber, saveAttempt } from '../../storage/assessments';
import { drawGuides, drawSkeleton } from '../draw';
import { CheckList, LevelBubble } from '../components/common';
import { Icon, type IconName } from '../components/kit';

type CapturePhase = 'loading' | 'framing' | 'countdown' | 'recording' | 'saving' | 'error';

interface Props {
  assessmentId: string;
  view: View;
  onRecorded: (attemptId: string) => void;
  onBack: () => void;
}

const VIEW_TEXT: Record<View, string> = { side: 'Side view', front: 'Front view' };

function instructionFor(checks: CheckItem[]): string {
  const bad = checks.find((c) => c.blocking && c.status !== 'pass');
  if (bad) return bad.message;
  const warn = checks.find((c) => c.status === 'warn');
  return warn ? `Ready · ${warn.message}` : 'Ready to record';
}

export function Capture({ assessmentId, view, onRecorded, onBack }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhaseState] = useState<CapturePhase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [checks, setChecks] = useState<CheckItem[]>([]);
  const [instruction, setInstruction] = useState('Starting camera…');
  const [ready, setReady] = useState(false);
  const [readyProgress, setReadyProgress] = useState(0);
  const [roll, setRoll] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [voice, setVoice] = useState(isVoiceEnabled());
  const [elapsed, setElapsed] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [cameras, setCameras] = useState<{ deviceId: string; label: string }[]>([]);
  const [info, setInfo] = useState('');

  // Mutable state used inside the per-frame callback (no stale closures).
  const r = useRef({
    phase: 'loading' as CapturePhase,
    session: null as CameraSession | null,
    loop: null as LivePoseLoop | null,
    monitor: new MotionMonitor(),
    debouncer: new CheckDebouncer(FRAMING_CONFIG.debounceMs),
    readyTracker: new ReadyTracker(FRAMING_CONFIG.readyHoldMs),
    ready: false,
    lastChecks: [] as CheckItem[],
    lighting: null as Lighting | null,
    lastLightAt: 0,
    lastUiAt: 0,
    lightCanvas: typeof document !== 'undefined' ? document.createElement('canvas') : null,
    recorder: null as ClipRecorder | null,
    recordStart: 0,
    frames: [] as PoseFrame[],
    frameDims: { w: 0, h: 0 },
    autoStop: null as AutoStopDetector | null,
    setup: null as SetupSnapshot | null,
    finishing: false,
    countdownTimer: 0 as unknown as ReturnType<typeof setInterval>,
    unmounted: false,
  });

  const setPhase = (p: CapturePhase) => {
    r.current.phase = p;
    setPhaseState(p);
  };

  useEffect(() => {
    const s = r.current;
    s.unmounted = false;
    (async () => {
      try {
        const session = getCameraSession() ?? (await openCamera());
        s.session = session;
        await attach(session);
        const { landmarker } = await getLiveLandmarker();
        if (s.unmounted) return;
        s.monitor.start();
        s.loop = new LivePoseLoop(videoRef.current!, landmarker, onLive);
        s.loop.start(FRAMING_CONFIG.liveFpsFraming);
        setPhase('framing');
        say(view === 'side' ? 'Side view. Stand side-on with arms overhead.' : 'Front view. Face the camera with arms overhead.');
        listCameras().then(setCameras).catch(() => undefined);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setPhase('error');
      }
    })();
    return () => {
      s.unmounted = true;
      s.loop?.stop();
      s.monitor.stop();
      clearInterval(s.countdownTimer);
      if (s.recorder?.recording) void s.recorder.stop().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  async function attach(session: CameraSession) {
    const v = videoRef.current!;
    v.srcObject = session.stream;
    v.muted = true;
    v.playsInline = true;
    await v.play().catch(() => undefined);
    setInfo(`${session.settings.width}×${session.settings.height} · ${Math.round(session.settings.fps)} fps`);
  }

  function onLive(res: LiveResult) {
    const s = r.current;
    const now = res.nowMs;
    s.frameDims = { w: res.width, h: res.height };

    // Overlay
    const c = overlayRef.current;
    if (c) {
      if (c.width !== res.width || c.height !== res.height) {
        c.width = res.width;
        c.height = res.height;
      }
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);
      if (s.phase !== 'recording') drawGuides(ctx, FRAMING_CONFIG.edgeMargin, s.ready);
      if (res.landmarks) drawSkeleton(ctx, res.landmarks);
    }

    if (s.phase === 'framing' || s.phase === 'countdown') {
      if (now - s.lastLightAt > 1000 && videoRef.current && s.lightCanvas) {
        s.lastLightAt = now;
        s.lighting = measureLighting(videoRef.current, res.landmarks ? bodyBox(res.landmarks) : null, s.lightCanvas);
      }
      const tilt = s.monitor.tilt();
      const fr = runFramingChecks({
        landmarks: res.landmarks,
        poseCount: res.poseCount,
        width: res.width,
        height: res.height,
        view,
        tilt,
        motionStd: s.monitor.stillness(),
        lighting: s.lighting,
      });
      const shown = s.debouncer.update(fr.checks, now);
      s.lastChecks = shown;
      const allPass = shown.filter((x) => x.blocking).every((x) => x.status === 'pass');
      const rt = s.readyTracker.update(allPass, now);
      const becameReady = rt.ready && !s.ready;
      s.ready = rt.ready;
      const text = instructionFor(shown);
      if (s.phase === 'framing') {
        if (becameReady) say('Ready. Tap record.');
        else if (!rt.ready) sayThrottled(text, FRAMING_CONFIG.voiceIntervalMs);
      }
      if (now - s.lastUiAt > 150 || becameReady) {
        s.lastUiAt = now;
        setChecks(shown);
        setInstruction(rt.ready ? 'Ready to record' : text);
        setReady(rt.ready);
        setReadyProgress(rt.progress);
        setRoll(tilt ? tilt.rollDeg : null);
      }
    } else if (s.phase === 'recording') {
      const tMs = now - s.recordStart;
      s.frames.push({ index: s.frames.length, tMs, landmarks: res.landmarks, poseCount: res.poseCount });
      const st = s.autoStop!.update(tMs, res.landmarks);
      if (now - s.lastUiAt > 200) {
        s.lastUiAt = now;
        setElapsed(tMs);
        setInstruction(st === 'waiting' ? 'Recording · squat now' : st === 'in-rep' ? 'Recording · back up to standing' : 'Recording · hold still');
      }
      if (st === 'done' || tMs > QUALITY_CONFIG.maxRecordingMs) void finishRecording();
    }
  }

  function startCountdown() {
    const s = r.current;
    if (s.phase !== 'framing') return;
    setPhase('countdown');
    let n = QUALITY_CONFIG.countdownSec;
    setCount(n);
    say(String(n));
    beep(660);
    s.countdownTimer = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        clearInterval(s.countdownTimer);
        setCount(0);
        startRecording();
      } else {
        setCount(n);
        say(String(n));
        beep(660);
      }
    }, 1000);
  }

  function startRecording() {
    const s = r.current;
    if (!s.session || s.unmounted) return;
    try {
      const tilt = s.monitor.tilt();
      s.setup = {
        checks: s.lastChecks,
        rollDeg: tilt?.rollDeg ?? null,
        pitchDeg: tilt?.pitchDeg ?? null,
        camera: s.session.settings,
        userAgent: navigator.userAgent,
      };
      s.recorder = new ClipRecorder(s.session.stream);
      s.frames = [];
      s.finishing = false;
      s.autoStop = new AutoStopDetector({
        armDrop: MOVEMENT_CONFIG.repArmDrop,
        endDrop: MOVEMENT_CONFIG.repEndDrop,
        holdMs: QUALITY_CONFIG.autoStopHoldMs,
      });
      s.monitor.resetMax();
      s.recordStart = s.recorder.start();
      s.loop?.setFps(QUALITY_CONFIG.liveFpsRecording);
      setPhase('recording');
      beep(1100, 200);
      say('Go');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    }
  }

  async function finishRecording() {
    const s = r.current;
    if (s.finishing || !s.recorder) return;
    s.finishing = true;
    setPhase('saving');
    setInstruction('Checking the recording…');
    beep(520, 250);
    try {
      const thumbnail = await snapshot(videoRef.current!);
      const clip = await s.recorder.stop();
      s.recorder = null;
      s.loop?.setFps(FRAMING_CONFIG.liveFpsFraming);
      const liveTrack = {
        view,
        width: s.frameDims.w,
        height: s.frameDims.h,
        source: 'live' as const,
        model: 'lite',
        frames: s.frames,
      };
      const motionMaxStd = s.monitor.maxStdSinceReset();
      const { quality } = runQualityCheck({ liveTrack, view, motionMaxStd });
      const n = await nextAttemptNumber(assessmentId, view);
      const id = newId('at');
      await saveAttempt({
        id,
        assessmentId,
        view,
        n,
        blob: clip.blob,
        mimeType: clip.mimeType,
        recordedAt: Date.now(),
        durationMs: clip.durationMs,
        camera: { ...s.session!.settings },
        setup: s.setup!,
        liveTrack,
        motionMaxStd,
        quality,
        thumbnail: thumbnail ?? undefined,
      });
      say(quality.verdict === 'pass' ? 'Done.' : 'Done. Please check the recording.');
      if (!s.unmounted) onRecorded(id);
    } catch (e) {
      setError(`Could not save the recording: ${e instanceof Error ? e.message : String(e)}`);
      setPhase('error');
    }
  }

  async function switchLens(deviceId: string) {
    const s = r.current;
    try {
      s.session = await openCamera(deviceId);
      await attach(s.session);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const recording = phase === 'recording';
  const cls = recording ? 'rec' : ready ? 'ok' : 'bad';
  const icons = checkIcons(checks, view);
  const sub =
    phase === 'error' ? error ?? ''
      : recording ? 'Stops by itself when they are standing again'
        : phase === 'countdown' ? 'Get ready'
          : ready ? 'All checks passed · tap the button'
            : phase === 'loading' || phase === 'saving' ? '' : 'Fix this to unlock recording';
  const R = 46;
  const C = 2 * Math.PI * R;

  return (
    <div class="capture">
      <div class="stage">
        <video ref={videoRef} playsInline muted autoPlay />
        <canvas ref={overlayRef} class="overlay" />
        <div class="cam-top">
          <div class="row">
            {recording ? (
              <span class="cam-chip rec"><span class="rec-dot" /> REC · <span class="num">{(elapsed / 1000).toFixed(1)} s</span></span>
            ) : (
              <span class="cam-chip">{VIEW_TEXT[view].toUpperCase()} · {view === 'side' ? 1 : 2} OF 2</span>
            )}
            <span class="spacer" />
            {!recording && (
              <button class="icon-btn round" onClick={onBack} disabled={phase === 'saving'} aria-label="Close camera"><Icon name="close" size={18} stroke={2.4} /></button>
            )}
          </div>
          <div class={`banner ${phase === 'error' ? 'bad' : cls}`} aria-live="polite">
            <div class="ico"><Icon name={recording ? 'camera' : ready ? 'check' : 'info'} size={20} stroke={2.6} /></div>
            <div>
              <b>{phase === 'error' ? 'Camera problem' : instruction}</b>
              {sub && <span>{sub}</span>}
            </div>
          </div>
        </div>
        {phase === 'countdown' && count > 0 && <div class="countdown">{count}</div>}
        {drawer && phase !== 'recording' && (
          <div class="drawer">
            <div class="row"><b>Setup checks</b><span class="spacer" /><button class="btn small" onClick={() => setDrawer(false)}>Close</button></div>
            <CheckList checks={checks} />
            <p class="muted small" style={{ marginTop: 8 }}>{info}</p>
            {cameras.length > 1 && (
              <div style={{ marginTop: 8 }}>
                <label>Camera lens (use the 1× main lens)</label>
                <select onChange={(e) => switchLens((e.target as HTMLSelectElement).value)}>
                  {cameras.map((c) => (
                    <option key={c.deviceId} value={c.deviceId} selected={c.deviceId === r.current.session?.settings.deviceId}>{c.label}</option>
                  ))}
                </select>
              </div>
            )}
            <button class="btn small block" style={{ marginTop: 10 }} disabled={phase !== 'framing'} onClick={() => { setDrawer(false); startCountdown(); }}>
              Record without passing checks (testing)
            </button>
          </div>
        )}
      </div>
      <div class="sheet">
        <button class="checkrow" onClick={() => setDrawer(!drawer)} disabled={recording} aria-label="Show all setup checks">
          {icons.map((c) => (
            <span class={`c ${c.status}`} key={c.label}>
              <i><Icon name={c.status === 'pass' ? 'check' : c.icon} size={16} stroke={c.status === 'pass' ? 3 : 2.2} /></i>
              {c.label}
            </span>
          ))}
        </button>
        <div class="controls">
          <LevelBubble rollDeg={roll} maxRoll={FRAMING_CONFIG.maxRollDeg} />
          {recording ? (
            <button class="rec-btn stop ready" onClick={() => void finishRecording()} aria-label="Stop recording"><span /></button>
          ) : (
            <button class={`rec-btn ${ready ? 'ready' : ''}`} disabled={!ready || phase !== 'framing'} onClick={startCountdown} aria-label="Start recording">
              <span />
              {!ready && readyProgress > 0 && (
                <svg class="prog" width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
                  <circle cx="48" cy="48" r={R} fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round"
                    stroke-dasharray={`${(readyProgress * C).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90 48 48)" />
                </svg>
              )}
            </button>
          )}
          <div style={{ justifySelf: 'end', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <span class="eyebrow">Voice</span>
            <button class="icon-btn" onClick={() => { setVoiceEnabled(!voice); setVoice(!voice); }} aria-label={voice ? 'Turn voice prompts off' : 'Turn voice prompts on'}>
              <Icon name={voice ? 'voiceOn' : 'voiceOff'} />
            </button>
          </div>
        </div>
        <p class="tiny muted" style={{ textAlign: 'center' }}>
          {recording ? 'Stops by itself when they are standing again' : 'Tap the icons to see every check'}
        </p>
      </div>
    </div>
  );
}

const ICON_GROUPS: { label: string; icon: IconName; ids: string[] }[] = [
  { label: 'Body', icon: 'body', ids: ['person', 'visible', 'margin'] },
  { label: 'Distance', icon: 'ruler', ids: ['size'] },
  { label: 'Centred', icon: 'target', ids: ['centre'] },
  { label: 'View', icon: 'turn', ids: ['view'] },
  { label: 'Level', icon: 'level', ids: ['level'] },
  { label: 'Still', icon: 'still', ids: ['still'] },
];

/** The six check icons on the camera sheet: green when every check in the group passes. */
function checkIcons(checks: CheckItem[], view: View): { label: string; icon: IconName; status: 'pass' | 'fail' | 'unknown' }[] {
  return ICON_GROUPS.map((g) => {
    const mine = checks.filter((c) => g.ids.includes(c.id));
    const status = mine.length === 0 ? 'unknown'
      : mine.some((c) => c.status === 'fail' || c.status === 'warn') ? 'fail'
        : mine.every((c) => c.status === 'pass') ? 'pass' : 'unknown';
    const label = g.label === 'View' ? (view === 'side' ? 'Side-on' : 'Facing') : g.label;
    return { label, icon: g.icon, status };
  });
}

async function snapshot(video: HTMLVideoElement): Promise<Blob | null> {
  if (!video.videoWidth) return null;
  const c = document.createElement('canvas');
  const scale = 240 / video.videoHeight;
  c.width = Math.round(video.videoWidth * scale);
  c.height = 240;
  c.getContext('2d')!.drawImage(video, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', 0.7));
}

// Developer debug page (not linked from the app): load any video, run the Module 7 pipeline,
// scrub frames with the skeleton, see baseline / bottom / phases, export the track as a test fixture.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PoseTrack, View } from '../src/types/pose';
import type { Movement } from '../src/types/movement';
import { analyzeVideo } from '../src/pose/analyze-video';
import { cleanTrack } from '../src/pose/clean-track';
import { analyzeMovement } from '../src/movement/analyze-movement';
import { disposeVideo, estimateFps, grabCanvas, loadVideo, seekFrame } from '../src/pose/frame-stepper';
import { measureSide } from '../src/measurements/side';
import { measureFront } from '../src/measurements/front';
import { evaluateReading } from '../src/results/evaluate';
import { renderReadingImages } from '../src/results/annotate';
import { fileStem, verdictTone } from '../src/report/format';
import { buildPdf } from '../src/report/pdf-export';
import { combineReport, measureAll } from '../src/results/combine';
import type { AssessmentReport, EvaluatedReading, ReportImages } from '../src/types/report';
import type { ModelKind } from '../src/pose/landmarker';
import { drawSkeleton } from '../src/ui/draw';
import { MovementView } from '../src/ui/components/MovementView';
import { MovementPlayback } from '../src/ui/components/MovementPlayback';
import { ProgressBar, TopBar, downloadBlob, fmtTime } from '../src/ui/components/common';
import '../src/ui/styles/app.css';

interface Result {
  raw: PoseTrack;
  clean: PoseTrack;
  movement: Movement;
  meta: string;
  view: View;
  fps: number;
}

interface MeasuredCard {
  r: EvaluatedReading;
  img: string | null;
}

/** Modules 8-10 on one video: the readings for that view, with their annotated frames, and a PDF. */
function Measurements({ blob, name, result }: { blob: Blob; name: string; result: Result }) {
  const [cards, setCards] = useState<MeasuredCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<{ report: AssessmentReport; images: ReportImages } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    (async () => {
      const ctx = { track: result.clean, movement: result.movement, fps: result.fps };
      const raw = result.view === 'side' ? measureSide(ctx) : measureFront(ctx);
      const readings = raw.map(evaluateReading);
      const { video, url } = await loadVideo(blob);
      const out: MeasuredCard[] = [];
      const images: ReportImages = {};
      try {
        for (const r of readings) {
          let img: string | null = null;
          if (r.frameIdx !== null) {
            await seekFrame(video, r.tMs! / 1000);
            const ims = await renderReadingImages(grabCanvas(video), r, result.clean.frames[r.frameIdx].landmarks);
            images[r.id] = ims;
            img = URL.createObjectURL(ims.annotated);
            urls.push(img);
          }
          out.push({ r, img });
        }
      } finally {
        disposeVideo(video, url);
      }
      // Single-view report: the other view's measurements show as "not measured".
      const all = measureAll(result.view === 'side' ? ctx : null, result.view === 'front' ? ctx : null);
      const rep = combineReport({
        participantCode: name.replace(/\.[^.]+$/, '').toUpperCase(),
        // Single-view test report: the summary cards show this view's own readings.
        keyFindings: result.view === 'front' ? ['pelvisShift', 'kneeTracking', 'wristHeight'] : undefined,
        assessmentDate: Date.now(),
        readings: all,
        views: {
          [result.view]: {
            attemptId: name, attemptNo: 1, fps: result.fps, width: result.clean.width, height: result.clean.height,
            model: result.meta.split(' · ')[0], delegate: result.meta.split(' · ')[1] ?? '', frames: result.clean.frames.length,
            flags: result.movement.flags, measuredSide: result.movement.side, qualityVerdict: 'not checked (uploaded file)',
          },
        },
      });
      if (alive) {
        setCards(out);
        setReport({ report: rep, images });
      }
    })().catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [blob, result]);

  async function pdf() {
    if (!report) return;
    setPdfBusy(true);
    try {
      const out = await buildPdf(report.report, report.images);
      (window as unknown as { __lastPdf?: Blob }).__lastPdf = out;
      downloadBlob(out, `${fileStem(report.report)}_${result.view}_report.pdf`);
    } finally {
      setPdfBusy(false);
    }
  }

  if (error) return <div class="card"><p class="error">{error}</p></div>;
  if (!cards) return <div class="card muted">Measuring…</div>;
  return (
    <div class="report" id="measurements">
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <h2 class="r-h2" style={{ margin: 0 }}>{result.view === 'side' ? 'Side view' : 'Front view'} measurements</h2>
        <button class="btn small" id="pdf-btn" disabled={!report || pdfBusy} onClick={pdf}>{pdfBusy ? 'Making PDF…' : 'Download PDF'}</button>
      </div>
      {cards.map(({ r, img }) => (
        <div class="detail" key={r.id} data-id={r.id}>
          <div class="detail-img">{img ? <img src={img} alt={r.name} /> : <div class="noimg">No frame</div>}</div>
          <div class="detail-body">
            <div class="kick">{String(r.n).padStart(2, '0')} · {r.view} view</div>
            <h3>{r.name}</h3>
            <div class="big">{r.display}</div>
            <span class={`pill ${verdictTone(r)}`}>{r.verdictLabel}</span>
            <dl class="fields">
              <dt>Reference</dt><dd>{r.reference}</dd>
              <dt>Interpretation</dt><dd>{r.interpretation}</dd>
              <dt>Where</dt><dd>{r.tMs === null ? '—' : `${fmtTime(r.tMs)} · frame ${r.frameNo}`}</dd>
              <dt>Confidence</dt><dd>{r.confidence === 'ok' ? 'Normal' : `Low · ${r.notes.join('; ')}`}</dd>
            </dl>
          </div>
        </div>
      ))}
    </div>
  );
}

function Scrubber({ blob, track, movement }: { blob: Blob; track: PoseTrack; movement: Movement }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [idx, setIdx] = useState(movement.bottomIdx ?? 0);
  const vid = useRef<{ video: HTMLVideoElement; url: string } | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let alive = true;
    loadVideo(blob).then((v) => {
      if (alive) {
        vid.current = v;
        void draw(idx);
      } else disposeVideo(v.video, v.url);
    });
    return () => {
      alive = false;
      if (vid.current) disposeVideo(vid.current.video, vid.current.url);
      vid.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  async function draw(i: number) {
    const v = vid.current;
    const c = canvas.current;
    if (!v || !c || busy.current) return;
    busy.current = true;
    await seekFrame(v.video as HTMLVideoElement, track.frames[i].tMs / 1000);
    c.width = v.video.videoWidth;
    c.height = v.video.videoHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(v.video, 0, 0);
    const l = track.frames[i].landmarks;
    if (l) drawSkeleton(ctx, l);
    busy.current = false;
  }

  const f = track.frames[idx];
  return (
    <div class="card stack">
      <h2>Frame scrubber</h2>
      <canvas ref={canvas} style={{ width: '100%', borderRadius: 10, background: '#000' }} />
      <input type="range" min={0} max={track.frames.length - 1} value={idx} style={{ width: '100%' }}
        onInput={(e) => { const i = +(e.target as HTMLInputElement).value; setIdx(i); void draw(i); }} />
      <div class="small muted">
        #{idx} · {fmtTime(f.tMs)} · phase {movement.phases[idx] ?? '—'} · hip drop {Number.isFinite(movement.hipDrop[idx]) ? (movement.hipDrop[idx] * 100).toFixed(1) + '%' : '—'}
        {f.landmarks?.some((l) => l.flag === 'interp') ? ' · interpolated points (pink)' : ''}
      </div>
    </div>
  );
}

function Debug() {
  const [file, setFile] = useState<File | null>(null);
  const [view, setView] = useState<View>('side');
  const [model, setModel] = useState<ModelKind>('full');
  const [fps, setFps] = useState(30);
  const [fpsAuto, setFpsAuto] = useState(true);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function run(f: File | null = file, v: View = view, fixedFps?: number) {
    if (!f) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      // Files from outside the app: measure the real frame rate (frame numbers depend on it).
      // Note: the estimate needs a visible page; a hidden tab falls back to the field value.
      const realFps = fixedFps ?? (fpsAuto ? await estimateFps(f, fps) : fps);
      setFps(realFps);
      const res = await analyzeVideo(f, { view: v, model, fps: realFps, onProgress: (d, t) => setProgress(d / t) });
      const { clean, longGapCount } = cleanTrack(res.track);
      const movement = analyzeMovement(clean, { longGapCount });
      setResult({ raw: res.track, clean, movement, meta: `${model} · ${res.delegate} · ${(res.elapsedMs / 1000).toFixed(1)} s`, view: v, fps: realFps });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  // ?clip=/dev/clips/side-test.mp4&view=side[&fps=25] loads a clip from the dev server and runs it (for testing).
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const clip = q.get('clip');
    if (!clip) return;
    const v = (q.get('view') as View) || 'side';
    const fixedFps = Number(q.get('fps')) || undefined;
    setView(v);
    if (fixedFps) setFpsAuto(false);
    fetch(clip)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`Could not load ${clip}`))))
      .then((b) => {
        const f = new File([b], clip.split('/').pop() || 'clip.mp4', { type: b.type || 'video/mp4' });
        setFile(f);
        return run(f, v, fixedFps);
      })
      .catch((e) => setError(String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <TopBar title="Debug · Module 7 pipeline" />
      <main class="screen stack">
        <div class="card stack">
          <div>
            <label>Video file</label>
            <input type="file" accept="video/*" onChange={(e) => setFile((e.target as HTMLInputElement).files?.[0] ?? null)} />
          </div>
          <div class="row">
            <div style={{ flex: 1 }}>
              <label>View</label>
              <select value={view} onChange={(e) => setView((e.target as HTMLSelectElement).value as View)}>
                <option value="side">Side</option><option value="front">Front</option>
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label>Model</label>
              <select value={model} onChange={(e) => setModel((e.target as HTMLSelectElement).value as ModelKind)}>
                <option value="lite">lite</option><option value="full">full</option><option value="heavy">heavy</option>
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label>Video fps {fpsAuto ? '(auto)' : ''}</label>
              <input type="text" inputMode="numeric" value={fps} onInput={(e) => { setFpsAuto(false); setFps(+(e.target as HTMLInputElement).value || 30); }} />
            </div>
          </div>
          <button class="btn primary block" disabled={!file || busy} onClick={() => run()}>{busy ? 'Analysing…' : 'Analyse'}</button>
          {busy && <ProgressBar value={progress} />}
          {error && <p class="error">{error}</p>}
        </div>
        {result && file && (
          <>
            <Measurements blob={file} name={file.name} result={result} />
            <MovementView title={`${result.view} view`} track={result.clean} movement={result.movement} fps={result.fps} blob={file} meta={result.meta} />
            <div class="card flat">
              <h2 class="r-h2">Movement playback</h2>
              <MovementPlayback blob={file} track={result.clean} movement={result.movement} fps={result.fps} />
            </div>
            <Scrubber blob={file} track={result.clean} movement={result.movement} />
            <div class="actions">
              <button class="btn" onClick={() => downloadBlob(new Blob([JSON.stringify(result.raw)], { type: 'application/json' }), `${file.name}.raw-track.json`)}>
                Export raw track (fixture)
              </button>
            </div>
          </>
        )}
      </main>
    </>
  );
}

render(<Debug />, document.getElementById('app')!);

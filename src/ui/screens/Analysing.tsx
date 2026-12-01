// Frame-by-frame full-model analysis of the kept videos (Module 7), then the report (Modules 8-10).
import { useEffect, useRef, useState } from 'preact/hooks';
import type { View } from '../../types/pose';
import { closeCamera } from '../../capture/camera';
import { closeLiveLandmarker } from '../../pose/landmarker';
import { getAssessment, getAttempt, saveAssessment } from '../../storage/assessments';
import { analyseAttempt } from '../../app/analyse';
import { buildReport } from '../../app/build-report';
import { Header, Icon, Ring } from '../components/kit';

const VIEWS: View[] = ['side', 'front'];
const NAME: Record<View, string> = { side: 'Side view', front: 'Front view' };

type StageState = 'done' | 'active' | 'todo';
interface Stage { key: string; title: string; sub: string; state: StageState; pct?: number }

export function Analysing(props: { assessmentId: string; onDone: () => void; onBack: () => void }) {
  const [views, setViews] = useState<View[]>([]);
  const [current, setCurrent] = useState<number>(0); // index into views; views.length = building report
  const [frames, setFrames] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [doneInfo, setDoneInfo] = useState<Partial<Record<View, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const started = useRef(0);

  useEffect(() => {
    // Free the camera and the live model before the heavier analysis (phone memory).
    closeCamera();
    closeLiveLandmarker();
    const ctrl = new AbortController();
    abort.current = ctrl;
    (async () => {
      try {
        setError(null);
        const a = await getAssessment(props.assessmentId);
        if (!a) throw new Error('Assessment not found');
        // Recorded assessments keep both views; uploaded ones may have only one.
        const vs = VIEWS.filter((v) => a.kept[v]);
        if (vs.length === 0) throw new Error('No video kept');
        if (a.source !== 'uploaded' && vs.length < 2) throw new Error(`No ${a.kept.side ? 'front' : 'side'} video kept`);
        setViews(vs);
        for (const [i, view] of vs.entries()) {
          setCurrent(i);
          const keptId = a.kept[view]!;
          if (a.analysis[view]?.attemptId === keptId) {
            setDoneInfo((d) => ({ ...d, [view]: `${a.analysis[view]!.clean.frames.length} frames` }));
            continue; // already analysed
          }
          const attempt = await getAttempt(keptId);
          if (!attempt) throw new Error(`The kept ${view} video is missing`);
          setFrames({ done: 0, total: 0 });
          started.current = performance.now();
          const result = await analyseAttempt(attempt, (d, t) => setFrames({ done: d, total: t }), ctrl.signal);
          a.analysis[view] = result;
          await saveAssessment(a);
          setDoneInfo((d) => ({ ...d, [view]: `${result.clean.frames.length} frames${result.movement.baseline ? ' · standing start and lowest point found' : ''}` }));
        }
        // Modules 8-10: measurements, verdicts and annotated frames.
        setCurrent(vs.length);
        setFrames({ done: 0, total: 0 });
        a.status = 'analysed';
        await buildReport(a, (d, t) => setFrames({ done: d, total: t }));
        props.onDone();
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const building = views.length > 0 && current >= views.length;
  const frac = frames.total ? frames.done / frames.total : 0;
  // Overall progress for the tracker: each view is one unit, building the report is one more.
  const overall = views.length ? Math.min(1, (Math.min(current, views.length) + frac) / (views.length + 1)) : 0;
  const elapsed = (performance.now() - started.current) / 1000;
  const eta = !building && frac > 0.08 ? Math.max(1, Math.round((elapsed / frac) * (1 - frac))) : null;

  const stages: Stage[] = [
    ...views.map((v, i): Stage => ({
      key: v,
      title: i < current ? `${NAME[v]} analysed` : NAME[v],
      sub: i < current ? doneInfo[v] ?? 'Done' : i === current ? 'Finding body points in every frame' : 'Waiting',
      state: i < current ? 'done' : i === current ? 'active' : 'todo',
      pct: i === current ? frac : undefined,
    })),
    { key: 'measure', title: '10 measurements', sub: 'Angles and offsets on the exact frames', state: building ? 'active' : 'todo' },
    { key: 'report', title: 'Report', sub: 'Readings drawn on the video frames', state: building ? 'active' : 'todo', pct: building ? frac : undefined },
  ];

  const heading = error ? 'Analysis stopped' : building ? 'Building the report' : views.length ? `Analysing the ${NAME[views[current]]?.toLowerCase()}` : 'Preparing…';

  return (
    <main class="screen" style={{ gap: 22 }}>
      <Header onBack={() => { abort.current?.abort(); props.onBack(); }} backLabel="Stop and go home" step={3} partial={overall} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, paddingTop: 8 }}>
        <Ring value={frac} size={210} stroke={16} label={`${Math.round(frac * 100)} percent`}>
          <b style={{ fontSize: 54 }}>{Math.round(frac * 100)}%</b>
          <span>{frames.total ? (building ? `${frames.done} of ${frames.total} images` : `${frames.done} of ${frames.total} frames`) : 'Starting…'}</span>
        </Ring>
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ fontSize: 24 }}>{heading}</h1>
          <p class="muted small" style={{ marginTop: 6 }}>{error ? '' : eta ? `About ${eta} seconds left for this view` : 'This takes about 20–45 seconds per view'}</p>
        </div>
      </div>

      {error ? (
        <div class="card flat">
          <p class="error">{error}</p>
          <button class="btn primary block" onClick={() => setRun(run + 1)}><Icon name="retry" /> Try again</button>
        </div>
      ) : (
        <div class="list stages">
          {stages.map((s) => (
            <div class={`stage-row ${s.state}`} key={s.key}>
              <span class="st">{s.state === 'done' ? <Icon name="check" size={15} stroke={3} /> : null}</span>
              <div class="grow"><b>{s.title}</b><span>{s.sub}</span></div>
              {s.state === 'active' && s.pct !== undefined && <b class="num" style={{ color: 'var(--accent)' }}>{Math.round(s.pct * 100)}%</b>}
            </div>
          ))}
        </div>
      )}

      <div class="note" style={{ marginTop: 'auto' }}>
        <span style={{ color: 'var(--warn)' }}><Icon name="info" /></span>
        Keep this screen open and in front. Everything is analysed on this device; no video is uploaded.
      </div>
    </main>
  );
}

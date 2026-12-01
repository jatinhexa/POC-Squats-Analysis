// Module 11 (+ downloads of Module 12): the movement intelligence report on the phone.
// Score and "what stood out", key findings with the real frame and a band bar, then every measurement
// (tap for the annotated frame and details), placeholder next steps, and downloads.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Assessment, Attempt } from '../../types/attempt';
import type { View } from '../../types/pose';
import type { AssessmentReport, EvaluatedReading, ReportImages } from '../../types/report';
import { REPORT_CONFIG } from '../../config/report';
import { REFERENCES } from '../../config/reference-bands';
import { attemptFileName, getAssessment, getAttempt } from '../../storage/assessments';
import { buildReport, needsReport } from '../../app/build-report';
import { buildPdf } from '../../report/pdf-export';
import { reportToCsv } from '../../report/csv-export';
import { buildKinoveaPack } from '../../report/kinovea-pack';
import { fileStem, fmtDate, fmtStamp, tableNote, verdictTone, whereText } from '../../report/format';
import { MovementView } from '../components/MovementView';
import { MovementPlayback } from '../components/MovementPlayback';
import { ProgressBar, downloadBlob } from '../components/common';
import { BandBar, Chip, Header, Icon, Ring } from '../components/kit';

type Urls = Record<string, { annotated: string; raw: string }>;

function useImageUrls(images: ReportImages | undefined): Urls {
  const urls = useMemo(() => {
    const out: Urls = {};
    for (const [id, im] of Object.entries(images ?? {})) {
      if (im) out[id] = { annotated: URL.createObjectURL(im.annotated), raw: URL.createObjectURL(im.raw) };
    }
    return out;
  }, [images]);
  useEffect(() => () => Object.values(urls).forEach((u) => { URL.revokeObjectURL(u.annotated); URL.revokeObjectURL(u.raw); }), [urls]);
  return urls;
}

const TONE = { good: 'good', bad: 'bad', neutral: 'neutral', missing: 'missing' } as const;
const SHORT_VERDICT: Record<string, string> = { within: 'In band', below: 'Below band', above: 'Above band', pass: 'Pass', fail: 'Fail' };

function Pill({ r }: { r: EvaluatedReading }) {
  return <span class={`pill ${TONE[verdictTone(r)]}`}>{SHORT_VERDICT[r.verdict] ?? r.verdictLabel}</span>;
}

function band(r: EvaluatedReading): { min: number; max: number } | null {
  const ref = REFERENCES[r.id];
  return ref.type === 'band' && r.value !== null ? { min: ref.min, max: ref.max } : null;
}

function DetailCard({ r, report, img }: { r: EvaluatedReading; report: AssessmentReport; img?: { annotated: string; raw: string } }) {
  return (
    <div class="detail">
      <div class="detail-img">{img ? <img src={img.annotated} alt={`${r.name} measured on the video frame`} /> : <div class="noimg" style={{ height: 160 }}>No frame</div>}</div>
      <div>
        <div class="kick">{String(r.n).padStart(2, '0')} · {r.view} view</div>
        <h3>{r.name}</h3>
        <div class="big">{r.display}</div>
        <Pill r={r} />
        <dl class="fields">
          <dt>Reference</dt><dd>{r.reference}</dd>
          <dt>Interpretation</dt><dd>{r.interpretation}</dd>
          <dt>Where</dt><dd>{whereText(r, report)}</dd>
          <dt>How it's measured</dt><dd>{r.howMeasured}. Reported as: {r.reportedAs}.</dd>
          <dt>Confidence</dt><dd>{r.confidence === 'ok' ? 'Normal' : `Low${r.notes.length ? ` · ${r.notes.join('; ')}` : ''}`}</dd>
        </dl>
        {img && <a class="rawlink" href={img.raw} target="_blank" rel="noopener">Open the unmarked frame</a>}
      </div>
    </div>
  );
}

function KeyFinding({ r, img, open, onToggle }: { r: EvaluatedReading; img?: { annotated: string }; open: boolean; onToggle: () => void }) {
  const b = band(r);
  const refText = b ? `Band ${b.min}–${b.max}°` : r.verdict === 'reading' || r.verdict === 'not-measured' ? tableNote(r) : r.reference;
  return (
    <button class={`kf ${open ? 'open' : ''}`} onClick={onToggle} aria-expanded={open}>
      {img ? <img class="thumb" src={img.annotated} alt="" /> : <span class="thumb noimg">No frame</span>}
      <span class="body">
        <span class="row" style={{ alignItems: 'baseline' }}><span class="name grow">{r.name}</span><Pill r={r} /></span>
        <span class={`val ${r.display.length > 9 ? 'long' : ''}`}>{r.display}</span>
        {b && <BandBar value={r.value!} min={b.min} max={b.max} />}
        <span class="meta"><span>{refText}</span><span>{r.tMs !== null ? `${fmtStamp(r.tMs).replace(/^00:/, '0:')} · frame ${r.frameNo}` : ''}</span></span>
      </span>
    </button>
  );
}

/** The view to show in the Movement section: the chosen one if analysed, else whichever is. */
function shownView(a: Assessment, attempts: Partial<Record<View, Attempt>>, want: View): View | null {
  const ok = (v: View) => !!a.analysis[v] && !!attempts[v];
  return ok(want) ? want : ok('side') ? 'side' : ok('front') ? 'front' : null;
}

export function Report(props: { assessmentId: string; onHome: () => void }) {
  const [a, setA] = useState<Assessment | null>(null);
  const [attempts, setAttempts] = useState<Partial<Record<View, Attempt>>>({});
  const [building, setBuilding] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [mvView, setMvView] = useState<View>('side');

  async function load(rebuild = false) {
    setError(null);
    try {
      let as = await getAssessment(props.assessmentId);
      if (!as) throw new Error('Assessment not found');
      const out: Partial<Record<View, Attempt>> = {};
      for (const v of ['side', 'front'] as View[]) if (as.kept[v]) out[v] = await getAttempt(as.kept[v]!);
      setAttempts(out);
      if (rebuild || needsReport(as)) {
        setBuilding(0);
        as = await buildReport(as, (d, t) => setBuilding(d / t));
        setBuilding(null);
      }
      setA({ ...as });
    } catch (e) {
      setBuilding(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  useEffect(() => { void load(); }, [props.assessmentId]);

  const report = a?.report;
  const urls = useImageUrls(a?.reportImages);
  const byId = (id: string) => report!.readings.find((r) => r.id === id)!;
  const clipNames = {
    side: attempts.side && a ? attemptFileName(a.participantCode, attempts.side) : undefined,
    front: attempts.front && a ? attemptFileName(a.participantCode, attempts.front) : undefined,
  };
  const toggle = (id: string) => setOpen(open === id ? null : id);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    try { await fn(); } catch (e) { alert(`${label} failed: ${e instanceof Error ? e.message : String(e)}`); } finally { setBusy(null); }
  }

  const viewsText = report ? [report.views.side && 'side', report.views.front && 'front'].filter(Boolean).join(' and ') + ' view' : '';
  const badCount = report ? report.readings.filter((r) => ['below', 'above', 'fail'].includes(r.verdict)).length : 0;
  const nothingStoodOut = report ? report.standOut.length === 1 && report.standOut[0].startsWith('All banded') : false;

  return (
    <main class="screen" style={{ gap: 20 }}>
      <Header onBack={props.onHome} backLabel="Back to home" title={a?.participantCode ?? 'Report'}
        sub={report ? `${fmtDate(report.assessmentDate)} · ${viewsText}` : undefined}
        right={a?.source === 'uploaded' ? <Chip tone="info">Uploaded</Chip> : undefined} />

      {error && <div class="card flat"><p class="error">{error}</p><button class="btn block" onClick={() => load(true)}><Icon name="retry" /> Try again</button></div>}
      {building !== null && (
        <div class="card flat">
          <h2 style={{ fontSize: 18 }}>Building the report…</h2>
          <ProgressBar value={building} />
          <p class="small muted">Measuring the readings and drawing them on the video frames.</p>
        </div>
      )}

      {report && a && (
        <>
          <section class="hero" aria-label="Summary">
            <div class="row" style={{ gap: 18 }}>
              <Ring value={(report.score.value ?? 0) / 100} size={120} stroke={12} label={report.score.value === null ? 'No score' : `Movement score ${report.score.value} of 100`}>
                <b style={{ fontSize: 40 }}>{report.score.value ?? '–'}</b>
                <span>of 100</span>
              </Ring>
              <div class="stack" style={{ gap: 6 }}>
                <span class="eyebrow accent">Movement score</span>
                <span class="num" style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25 }}>
                  {report.score.scored ? `${report.score.ok} of ${report.score.scored} checks in range` : 'No banded readings'}
                </span>
                <span class="small muted">Placeholder score for the POC</span>
                {a.participant && (() => {
                  const p = a.participant;
                  const parts = [p.age && `Age ${p.age}`, p.sex && p.sex[0].toUpperCase() + p.sex.slice(1), p.heightCm && `${p.heightCm} cm`, p.weightKg && `${p.weightKg} kg`].filter(Boolean);
                  return parts.length ? <span class="small soft">{parts.join(' · ')}</span> : null;
                })()}
              </div>
            </div>
            <div class="stood">
              <span class="eyebrow">What stood out</span>
              {report.standOut.map((s, i) => (
                <div key={s}><span class={`dot ${nothingStoodOut ? 'good' : i < badCount ? 'bad' : 'warn'}`} />{s}</div>
              ))}
            </div>
          </section>

          <section class="stack" aria-labelledby="kf-h">
            <h2 id="kf-h">Key findings</h2>
            {report.keyFindings.map((id) => {
              const r = byId(id);
              return (
                <div key={id} class="stack" style={{ gap: 0 }}>
                  <KeyFinding r={r} img={urls[id]} open={open === id} onToggle={() => toggle(id)} />
                  {open === id && <DetailCard r={r} report={report} img={urls[id]} />}
                </div>
              );
            })}
          </section>

          <section class="stack" aria-labelledby="all-h">
            <div class="row" style={{ alignItems: 'baseline' }}>
              <h2 id="all-h">All measurements</h2><span class="spacer" /><span class="small muted">Tap for the frame</span>
            </div>
            <div class="list">
              {REPORT_CONFIG.order.filter((id) => !report.keyFindings.includes(id)).map((id) => {
                const r = byId(id);
                return (
                  <div key={id}>
                    <button class="list-row" onClick={() => toggle(id)} aria-expanded={open === id}>
                      <span class="k">{r.view.toUpperCase()}</span>
                      <span class="n">{r.name}</span>
                      <span class="v" style={{ maxWidth: '48%', color: r.verdict === 'not-measured' ? 'var(--muted)' : undefined }}>{r.display}</span>
                      {['pass', 'fail', 'below', 'above', 'within'].includes(r.verdict) && <Pill r={r} />}
                    </button>
                    {open === id && <DetailCard r={r} report={report} img={urls[id]} />}
                  </div>
                );
              })}
            </div>
          </section>

          {(['side', 'front'] as View[]).some((v) => a.analysis[v] && attempts[v]) && (
            <section class="stack" aria-labelledby="mv-h">
              <div class="row">
                <h2 id="mv-h">Movement</h2>
                <span class="spacer" />
                <div class="seg-ctl" role="group" aria-label="Choose view">
                  {(['side', 'front'] as View[]).filter((v) => a.analysis[v] && attempts[v]).map((v) => (
                    <button key={v} aria-pressed={shownView(a, attempts, mvView) === v} onClick={() => setMvView(v)}>{v === 'side' ? 'Side' : 'Front'}</button>
                  ))}
                </div>
              </div>
              <p class="small muted">The video with the body points found in every frame. Play it, drag the slider, or tap the chart.</p>
              {(() => {
                const v = shownView(a, attempts, mvView)!;
                const an = a.analysis[v]!;
                return <MovementPlayback key={v} blob={attempts[v]!.blob} track={an.clean} movement={an.movement} fps={attempts[v]!.camera.fps || 30} />;
              })()}
            </section>
          )}

          <section class="card flat" aria-labelledby="next-h">
            <div class="row"><h2 id="next-h" style={{ fontSize: 17 }}>Suggested next steps</h2><span class="spacer" /><span class="eyebrow">Placeholder</span></div>
            {report.recommendations.map((s) => <p key={s} class="soft small">{s}</p>)}
            <div class="row wrap" style={{ gap: 8 }}>
              {report.exercises.map((e) => <span key={e} class="chip neutral" style={{ fontWeight: 600, padding: '6px 12px' }}>{e}</span>)}
            </div>
          </section>

          {report.dataNotes.length > 0 && (
            <section class="notes-card" aria-label="Data quality notes">
              <b>Data quality notes</b>
              <ul>{report.dataNotes.map((n) => <li key={n}>{n}</li>)}</ul>
            </section>
          )}

          <section class="stack" aria-label="Downloads">
            <button class="btn primary block" disabled={!!busy} onClick={() => run('PDF report', async () => downloadBlob(await buildPdf(report, a.reportImages ?? {}), `${fileStem(report)}_report.pdf`))}>
              <Icon name="download" /> {busy === 'PDF report' ? 'Making PDF…' : 'Download PDF report'}
            </button>
            <div class="grid-2">
              <button class="btn" disabled={!!busy} onClick={() => run('CSV', async () => downloadBlob(new Blob([reportToCsv(report, clipNames)], { type: 'text/csv' }), `${fileStem(report)}_readings.csv`))}>Readings CSV</button>
              <button class="btn" disabled={!!busy} onClick={() => run('Kinovea pack', async () => {
                const videos = (['side', 'front'] as View[]).filter((v) => attempts[v]).map((v) => ({ view: v, name: attemptFileName(a.participantCode, attempts[v]!), blob: attempts[v]!.blob }));
                downloadBlob(await buildKinoveaPack(report, a.reportImages ?? {}, videos), `${fileStem(report)}_kinovea-pack.zip`);
              })}>{busy === 'Kinovea pack' ? 'Packing…' : 'Kinovea pack'}</button>
              {(['side', 'front'] as View[]).map((v) => attempts[v] && (
                <button key={v} class="btn" onClick={() => downloadBlob(attempts[v]!.blob, attemptFileName(a.participantCode, attempts[v]!))}>{v === 'side' ? 'Side' : 'Front'} video</button>
              ))}
            </div>
            <p class="tiny muted">The Kinovea pack has both original videos, the raw and annotated frame for every measurement, the CSV and a README.</p>
          </section>

          <section class="card flat">
            <button class="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setShowDetails(!showDetails)} aria-expanded={showDetails}>
              {showDetails ? 'Hide' : 'Show'} technical details (frames, reference, key frames)
            </button>
            {showDetails && (['side', 'front'] as View[]).map((v) => {
              const an = a.analysis[v];
              return an ? (
                <MovementView key={v} title={v === 'side' ? 'Side view' : 'Front view'} track={an.clean} movement={an.movement}
                  fps={attempts[v]?.camera.fps || 30} blob={attempts[v]?.blob} meta={`${an.model} · ${an.delegate} · ${(an.elapsedMs / 1000).toFixed(1)} s`} />
              ) : null;
            })}
            <button class="btn small" style={{ alignSelf: 'flex-start' }} disabled={building !== null} onClick={() => load(true)}><Icon name="retry" size={16} /> Rebuild report</button>
          </section>
          <button class="btn block" onClick={props.onHome}>Back to home</button>
        </>
      )}
    </main>
  );
}

import { useEffect, useState } from 'preact/hooks';
import type { Assessment, ParticipantInfo } from '../../types/attempt';
import { createAssessment, discardAssessment, listAssessments } from '../../storage/assessments';
import { requestPersistentStorage } from '../../storage/db';
import { unlockAudio } from '../../capture/voice';
import { BrandMark, Chip, Icon, Ring } from '../components/kit';

interface Props {
  onStart: (assessmentId: string) => void;
  onUpload: (assessmentId: string) => void;
  onResume: (a: Assessment) => void;
  onOpenResults: (a: Assessment) => void;
}

function when(ms: number): string {
  const d = new Date(ms);
  const today = new Date();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + `, ${time}`;
}

function RecentRow({ a, onOpen, onDelete }: { a: Assessment; onOpen: () => void; onDelete: () => void }) {
  const done = a.status === 'analysed';
  const score = a.report?.score.value ?? null;
  const uploaded = a.source === 'uploaded';
  const detail = done
    ? `${a.report ? a.report.readings.filter((r) => r.value !== null).length : 0} readings${uploaded ? ' · uploaded videos' : ''}`
    : a.kept.side ? 'Side view kept' : 'Not recorded yet';
  return (
    <div class="row" style={{ gap: 8 }}>
      <button class="recent" onClick={onOpen}>
        {done ? (
          <Ring value={(score ?? 0) / 100} size={48} stroke={5} color={uploaded ? 'var(--info)' : 'var(--accent)'} label={score === null ? 'No score' : `Score ${score}`}>
            <b style={{ fontSize: 14 }}>{score ?? '–'}</b>
          </Ring>
        ) : (
          <div style={{ width: 48, height: 48, borderRadius: '50%', border: '5px solid var(--warn-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--warn)', flex: 'none' }}>
            <Icon name="clock" size={18} />
          </div>
        )}
        <span class="who">
          <b>{a.participantCode}</b>
          <span>{when(a.createdAt)} · {detail}</span>
        </span>
        {done ? <Chip tone={uploaded ? 'info' : 'good'}>{uploaded ? 'Uploaded' : 'Report ready'}</Chip> : <Chip tone="warn">Resume</Chip>}
      </button>
      <button class="icon-btn" onClick={onDelete} aria-label={`Delete ${a.participantCode}`}><Icon name="trash" size={18} /></button>
    </div>
  );
}

export function Home({ onStart, onUpload, onResume, onOpenResults }: Props) {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [list, setList] = useState<Assessment[]>([]);
  const [busy, setBusy] = useState(false);

  const refresh = () => listAssessments().then(setList).catch(() => setList([]));
  useEffect(() => {
    void refresh();
  }, []);

  function participant(): ParticipantInfo | undefined {
    const nm = name.trim();
    if (!nm) return undefined;
    const num = (s: string) => {
      const n = parseInt(s, 10);
      return Number.isFinite(n) ? n : undefined;
    };
    return { name: nm, age: num(age), sex: (sex || undefined) as ParticipantInfo['sex'], heightCm: num(height), weightKg: num(weight) };
  }

  async function start() {
    if (!name.trim()) return;
    setBusy(true);
    unlockAudio();
    void requestPersistentStorage();
    const a = await createAssessment(name, participant());
    onStart(a.id);
  }

  async function upload() {
    if (!name.trim()) return;
    setBusy(true);
    void requestPersistentStorage();
    const a = await createAssessment(name, participant());
    onUpload(a.id);
  }

  return (
    <main class="screen" style={{ gap: 22 }}>
      <div class="head">
        <BrandMark />
        <div class="title">
          <b class="num" style={{ fontSize: 16 }}>Squat Assessment</b>
          <span class="eyebrow">HexaCoder Technologies</span>
        </div>
      </div>

      <div>
        <h1 style={{ fontSize: 30 }}>Ready for an assessment?</h1>
        <p class="muted" style={{ marginTop: 8 }}>One overhead squat, filmed side-on and from the front.</p>
      </div>

      <div class="card">
        <div class="row">
          <span class="eyebrow accent">Participant</span>
          <span class="spacer" />
          <span class="small muted">Name required</span>
        </div>
        <div>
          <label for="name">Full name <span style={{ color: 'var(--accent-text)' }}>*</span></label>
          <input id="name" type="text" placeholder="e.g. Jordan Example" value={name} maxLength={60} autoComplete="off"
            onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </div>
        <button type="button" class="link-btn details-toggle" aria-expanded={showDetails} onClick={() => setShowDetails((v) => !v)}>
          {showDetails ? '– Hide details' : '+ Add age & details (optional)'}
        </button>
        {showDetails && (
          <div class="details">
            <div class="grid-2">
              <div>
                <label for="age">Age</label>
                <input id="age" type="number" inputMode="numeric" min={5} max={100} placeholder="years" value={age}
                  onInput={(e) => setAge((e.target as HTMLInputElement).value)} />
              </div>
              <div>
                <label for="sex">Sex</label>
                <select id="sex" value={sex} onChange={(e) => setSex((e.target as HTMLSelectElement).value)}>
                  <option value="">—</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            <div class="grid-2">
              <div>
                <label for="ht">Height</label>
                <div class="suffix">
                  <input id="ht" type="number" inputMode="numeric" min={100} max={230} placeholder="height" value={height}
                    onInput={(e) => setHeight((e.target as HTMLInputElement).value)} />
                  <span class="u">cm</span>
                </div>
              </div>
              <div>
                <label for="wt">Weight</label>
                <div class="suffix">
                  <input id="wt" type="number" inputMode="numeric" min={20} max={250} placeholder="weight" value={weight}
                    onInput={(e) => setWeight((e.target as HTMLInputElement).value)} />
                  <span class="u">kg</span>
                </div>
              </div>
            </div>
          </div>
        )}
        <button class="btn primary block" disabled={busy || !name.trim()} onClick={start}>
          Start assessment <Icon name="arrow" />
        </button>
        <button class="btn block" disabled={busy || !name.trim()} onClick={upload}>
          <Icon name="upload" size={18} /> Analyse uploaded videos
        </button>
        <span class="small muted" style={{ textAlign: 'center' }}>Record 2 views (~5 min) or analyse videos you already have.</span>
      </div>

      {list.length > 0 && (
        <section class="stack" aria-labelledby="recent-h">
          <h2 id="recent-h" style={{ fontSize: 18 }}>Recent</h2>
          {list.slice(0, 10).map((a) => (
            <RecentRow key={a.id} a={a}
              onOpen={() => (a.status === 'analysed' ? onOpenResults(a) : onResume(a))}
              onDelete={async () => {
                if (confirm(`Delete ${a.participantCode} and its videos from this device?`)) {
                  await discardAssessment(a.id);
                  void refresh();
                }
              }} />
          ))}
        </section>
      )}
      <p class="tiny muted" style={{ marginTop: 'auto' }}>Videos stay on this device unless you download them.</p>
    </main>
  );
}

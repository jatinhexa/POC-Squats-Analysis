import { Header, Icon } from '../components/kit';

/** Top-down placement picture: phone, 3 m, participant. */
function PlacementDiagram() {
  return (
    <svg class="diagram" viewBox="0 0 318 132" role="img" aria-label="Top view: phone on a stand 3 metres from the participant">
      <rect x="18" y="44" width="26" height="46" rx="6" fill="none" stroke="var(--soft)" stroke-width="2.5" />
      <circle cx="31" cy="53" r="3.5" fill="var(--soft)" />
      <line x1="56" y1="67" x2="246" y2="67" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="7 7" />
      <path d="M240 61 L248 67 L240 73" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      <ellipse cx="276" cy="67" rx="15" ry="30" fill="none" stroke="var(--soft)" stroke-width="2.5" />
      <circle cx="276" cy="67" r="8" fill="var(--soft)" />
      <text x="151" y="54" text-anchor="middle" fill="var(--text)" font-family="Space Grotesk, Inter, sans-serif" font-size="20" font-weight="700">3 m</text>
      <text x="151" y="90" text-anchor="middle" fill="var(--muted)" font-size="11">2.5 – 4 m works</text>
      <text x="31" y="112" text-anchor="middle" fill="var(--muted)" font-size="11">Phone</text>
      <text x="276" y="120" text-anchor="middle" fill="var(--muted)" font-size="11">Participant</text>
    </svg>
  );
}

const TILES = [
  { icon: 'phone' as const, t: 'Portrait, 1× lens', d: 'Back camera, not the 0.5× wide lens' },
  { icon: 'height' as const, t: 'Hip height', d: 'Lens about 1 m from the floor' },
  { icon: 'level' as const, t: 'Level and still', d: 'The app checks the tilt for you' },
  { icon: 'sun' as const, t: 'Even light', d: 'No bright window behind them' },
];

export function SetupGuide(props: { onNext: () => void; onBack: () => void }) {
  return (
    <main class="screen">
      <Header onBack={props.onBack} step={0} partial={0.5} />
      <div>
        <h1 style={{ fontSize: 26 }}>Set up the phone</h1>
        <p class="muted" style={{ marginTop: 6 }}>Do this once. Tape a mark for the stand and one for the feet.</p>
      </div>
      <div class="card flat"><PlacementDiagram /></div>
      <div class="grid-2">
        {TILES.map((x) => (
          <div class="tile" key={x.t}>
            <span style={{ color: 'var(--accent)' }}><Icon name={x.icon} size={26} stroke={2} /></span>
            <b>{x.t}</b>
            <span>{x.d}</span>
          </div>
        ))}
      </div>
      <div class="card flat">
        <span class="eyebrow">Participant</span>
        <div class="ticks">
          {['Arms straight overhead', 'Fitted clothes, heels visible', 'Side-on first, then turn to face the phone'].map((t) => (
            <div key={t}><span style={{ color: 'var(--accent)' }}><Icon name="check" size={18} stroke={2.6} /></span>{t}</div>
          ))}
        </div>
      </div>
      <div class="bottom">
        <button class="btn primary block" onClick={props.onNext}><Icon name="camera" /> Open camera</button>
      </div>
    </main>
  );
}

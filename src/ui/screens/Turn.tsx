import { useEffect } from 'preact/hooks';
import { say } from '../../capture/voice';
import { Header, Icon } from '../components/kit';

export function Turn(props: { onNext: () => void; onBack: () => void }) {
  useEffect(() => say('Side view saved. Turn to face the camera. Do not move the phone.'), []);
  return (
    <main class="screen">
      <Header onBack={props.onBack} step={2} partial={0.05} />
      <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 16 }}>
        <div style={{ width: 96, height: 96, borderRadius: '50%', background: 'var(--accent-soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="turn" size={44} stroke={2} />
        </div>
        <span class="chip good"><Icon name="check" size={14} stroke={3} /> Side view saved</span>
        <h1 style={{ fontSize: 26 }}>Now the front view</h1>
        <p class="muted" style={{ maxWidth: 320 }}>Ask the participant to turn 90° on the same floor mark to face the camera, arms overhead.</p>
      </div>
      <div class="note"><span style={{ color: 'var(--warn)' }}><Icon name="info" /></span>Don't move the phone. Both views use the same distance and level.</div>
      <div class="bottom">
        <button class="btn primary block" onClick={props.onNext}>Start front view <Icon name="arrow" /></button>
      </div>
    </main>
  );
}

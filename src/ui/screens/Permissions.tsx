import { useState } from 'preact/hooks';
import { openCamera } from '../../capture/camera';
import { requestMotionPermission } from '../../capture/sensors';
import { unlockAudio } from '../../capture/voice';
import { getLiveLandmarker } from '../../pose/landmarker';
import { Header, Icon } from '../components/kit';

export function Permissions(props: { onOk: () => void; onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function allow() {
    setBusy(true);
    setError(null);
    unlockAudio();
    // Motion permission must be requested inside the tap (iPhone).
    const motion = await requestMotionPermission();
    if (motion === 'denied') setNote('Motion access was not allowed, so the level check is advice only.');
    try {
      await openCamera();
      setNote('Loading the body-tracking model…');
      await getLiveLandmarker();
      props.onOk();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(
        /Permission|NotAllowed/i.test(msg)
          ? 'Camera access was blocked. Allow the camera for this site in the browser settings, then try again.'
          : `Could not start: ${msg}`,
      );
      setBusy(false);
    }
  }

  return (
    <main class="screen">
      <Header onBack={props.onBack} step={0} partial={0.9} />
      <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 14 }}>
        <div style={{ width: 88, height: 88, borderRadius: 28, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="camera" size={40} stroke={1.8} />
        </div>
        <h1 style={{ fontSize: 26 }}>Allow camera and sensors</h1>
        <p class="muted" style={{ maxWidth: 320 }}>The camera records the squat. The motion sensor checks that the phone is level and still. Video stays on this device.</p>
      </div>
      <div class="card flat">
        <div class="ticks">
          <div><span style={{ color: 'var(--accent)' }}><Icon name="camera" size={18} /></span>Back camera, used only during recording</div>
          <div><span style={{ color: 'var(--accent)' }}><Icon name="level" size={18} /></span>Motion sensor, for the level check</div>
        </div>
      </div>
      {note && <p class="small muted">{note}</p>}
      {error && <p class="error">{error}</p>}
      <div class="bottom">
        <button class="btn primary block" disabled={busy} onClick={allow}>{busy ? 'Starting…' : 'Allow and continue'}</button>
      </div>
    </main>
  );
}

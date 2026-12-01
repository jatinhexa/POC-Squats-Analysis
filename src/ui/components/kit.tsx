// Shared UI building blocks for the app's look: icons, step tracker, rings, band bars, header.
import type { ComponentChildren } from 'preact';

const PATHS: Record<string, string> = {
  back: 'M15 6l-6 6 6 6',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5 9-10',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  upload: 'M12 16V4M6 10l6-6 6 6M4 20h16',
  download: 'M12 4v12M6 10l6 6 6-6M4 20h16',
  camera: 'M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  clock: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4l3 2',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v5M12 16h.01',
  phone: 'M9.5 2h5A2.5 2.5 0 0 1 17 4.5v15a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 19.5v-15A2.5 2.5 0 0 1 9.5 2zM11 18h2',
  height: 'M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4',
  level: 'M5 9h14a3 3 0 0 1 0 6H5a3 3 0 0 1 0-6zM12 13.6a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  retry: 'M4 4v6h6M20 20v-6h-6M5 15a7 7 0 0 0 12 3M19 9a7 7 0 0 0-12-3',
  turn: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5',
  voiceOn: 'M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
  voiceOff: 'M11 5L6 9H3v6h3l5 4zM16 9l6 6M22 9l-6 6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  body: 'M12 5.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 8v7M8 22l4-7 4 7M6 10l6-2 6 2',
  ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  still: 'M5 12h14M12 5v14',
  play: 'M8 5v14l11-7z',
  file: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, stroke = 2.2, fill }: { name: IconName; size?: number; stroke?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'}
      stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The squat glyph used as the app mark. */
export function BrandMark() {
  return (
    <div class="brand-mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="4" r="2" /><path d="M8 2 L10 8 L14 8 L16 2" /><path d="M10 8 L9 13 L5 15 L7 21" /><path d="M14 8 L15 13 L19 15 L17 21" />
      </svg>
    </div>
  );
}

const STEPS = ['Setup', 'Side', 'Front', 'Report'];

/** Progress through the assessment. `current` 0..3; `partial` fills the current segment (0..1). */
export function StepTracker({ current, partial = 0 }: { current: number; partial?: number }) {
  return (
    <div class="tracker" role="list" aria-label={`Step ${current + 1} of 4: ${STEPS[current]}`}>
      {STEPS.map((s, i) => (
        <div key={s} role="listitem" class={`seg ${i === current ? 'current' : ''}`}>
          <div class="bar"><i style={{ width: `${i < current ? 100 : i === current ? Math.max(partial, 0.0001) * 100 : 0}%` }} /></div>
          <span class="lbl">{s.toUpperCase()}</span>
        </div>
      ))}
    </div>
  );
}

/** Header row: back button, then a step tracker or a title, then an optional right-side element. */
export function Header(props: { onBack?: () => void; step?: number; partial?: number; title?: string; sub?: string; right?: ComponentChildren; backLabel?: string }) {
  return (
    <div class="head">
      {props.onBack && (
        <button class="icon-btn" onClick={props.onBack} aria-label={props.backLabel ?? 'Back'}><Icon name="back" /></button>
      )}
      {props.step !== undefined ? (
        <StepTracker current={props.step} partial={props.partial} />
      ) : (
        <div class="title">
          {props.title && <b>{props.title}</b>}
          {props.sub && <span class="small muted">{props.sub}</span>}
        </div>
      )}
      {props.right}
    </div>
  );
}

/** Circular progress ring with centred content. value 0..1. */
export function Ring(props: { value: number; size?: number; stroke?: number; color?: string; children?: ComponentChildren; label?: string }) {
  const size = props.size ?? 56;
  const stroke = props.stroke ?? 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, props.value));
  return (
    <div class="ring" style={{ width: size, height: size }} role={props.label ? 'img' : undefined} aria-label={props.label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" stroke-width={stroke} />
        {v > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={props.color ?? 'var(--accent)'} stroke-width={stroke}
            stroke-linecap="round" stroke-dasharray={`${(v * c).toFixed(1)} ${c.toFixed(1)}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        )}
      </svg>
      <div class="center">{props.children}</div>
    </div>
  );
}

/**
 * Where a value sits against a reference band, e.g. 140° in 134–150°.
 * The scale spans the band plus room either side, widened to include the value.
 */
export function BandBar({ value, min, max }: { value: number; min: number; max: number }) {
  const span = max - min || 1;
  let lo = min - span * 1.5;
  let hi = max + span * 1.5;
  lo = Math.min(lo, value - span * 0.5);
  hi = Math.max(hi, value + span * 0.5);
  const pct = (x: number) => ((x - lo) / (hi - lo)) * 100;
  const inside = value >= min && value <= max;
  return (
    <div class="bandbar" role="img" aria-label={`${Math.round(value)} against a band of ${min} to ${max}`}>
      <div class="band" style={{ left: `${pct(min)}%`, width: `${pct(max) - pct(min)}%` }} />
      <div class={`mark ${inside ? '' : 'bad'}`} style={{ left: `${pct(value)}%` }} />
    </div>
  );
}

/** Small coloured status chip. */
export function Chip({ tone, children }: { tone: 'good' | 'warn' | 'bad' | 'info' | 'neutral' | 'missing'; children: ComponentChildren }) {
  return <span class={`chip ${tone}`}>{children}</span>;
}

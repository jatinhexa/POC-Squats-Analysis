// Spoken prompts and beeps: the participant is ~3 m away and can't read the screen.

const KEY = 'squat-poc-voice';
let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
})();
let lastText = '';
let lastAt = 0;
let audio: AudioContext | null = null;

export function isVoiceEnabled(): boolean {
  return enabled;
}

export function setVoiceEnabled(on: boolean): void {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* ignore */
  }
  if (!on) globalThis.speechSynthesis?.cancel();
}

/** Speak now (interrupting anything queued). */
export function say(text: string): void {
  if (!enabled || !globalThis.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.05;
  speechSynthesis.speak(u);
  lastText = text;
  lastAt = performance.now();
}

/** Speak an instruction only if it changed, and not more often than minIntervalMs. */
export function sayThrottled(text: string, minIntervalMs: number): void {
  const now = performance.now();
  if (text === lastText && now - lastAt < minIntervalMs * 3) return;
  if (now - lastAt < minIntervalMs) return;
  say(text);
}

/** Short beep (countdown / start / stop). Must be unlocked by a user tap first on iPhone. */
export function beep(freq = 880, ms = 120): void {
  if (!enabled) return;
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    g.gain.value = 0.15;
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + ms / 1000);
  } catch {
    /* audio unavailable */
  }
}

/** Call from a tap handler so iPhone allows sound later. */
export function unlockAudio(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    if (enabled && globalThis.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  } catch {
    /* ignore */
  }
}

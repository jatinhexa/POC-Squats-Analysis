// Live framing checks (Module 5). Pure: landmarks + sensor values in, check results + one instruction out.
import type { Landmark, View } from '../types/pose';
import type { CheckItem, CheckStatus } from '../types/attempt';
import { FRAMING_CONFIG } from '../config/framing';
import { LM, REQUIRED_LANDMARKS } from '../pose/landmark-ids';
import { classifyView } from '../movement/side-and-facing';
import { missingParts, visiblePoints } from '../movement/visibility';

export interface Tilt {
  rollDeg: number;
  pitchDeg: number;
}

export interface Lighting {
  /** Mean luma of the whole frame (0..255) */
  mean: number;
  /** Mean luma inside the person's bounding box */
  person: number;
  /** Mean luma outside the bounding box */
  background: number;
}

export interface FramingInput {
  landmarks: Landmark[] | null;
  poseCount: number;
  width: number;
  height: number;
  view: View;
  tilt: Tilt | null;
  motionStd: number | null;
  lighting: Lighting | null;
}

export interface FramingResult {
  checks: CheckItem[];
  allBlockingPass: boolean;
  /** The single most important thing to fix (or a ready message) */
  instruction: string;
}

type C = typeof FRAMING_CONFIG;

const item = (id: string, label: string, status: CheckStatus, message: string, blocking = true): CheckItem => ({
  id, label, status, message, blocking,
});

/** Bounding box of the required landmarks + nose, in pixels. */
export function bodyBox(l: Landmark[], pointsIn?: Landmark[]): { minX: number; maxX: number; minY: number; maxY: number } {
  const pts = pointsIn && pointsIn.length ? [...pointsIn, l[LM.NOSE]] : [...REQUIRED_LANDMARKS, LM.NOSE].map((k) => l[k]);
  return {
    minX: Math.min(...pts.map((p) => p.x)),
    maxX: Math.max(...pts.map((p) => p.x)),
    minY: Math.min(...pts.map((p) => p.y)),
    maxY: Math.max(...pts.map((p) => p.y)),
  };
}

export function runFramingChecks(input: FramingInput, cfg: C = FRAMING_CONFIG): FramingResult {
  const { landmarks: l, poseCount, width: W, height: H } = input;
  const checks: CheckItem[] = [];

  // 1. One person
  if (poseCount === 0 || !l) checks.push(item('person', 'Participant in frame', 'fail', 'Ask the participant to stand on the floor mark'));
  else if (poseCount > 1) checks.push(item('person', 'Participant in frame', 'fail', 'Only the participant should be in the frame'));
  else checks.push(item('person', 'Participant in frame', 'pass', 'One person detected'));

  const unknown = (id: string, label: string) => item(id, label, 'unknown', 'Waiting for the participant');

  if (l && poseCount >= 1) {
    // 2. Full body visible (with arms raised). Side view: either side of each joint is enough.
    const missing = missingParts(l, input.view, cfg.minVisibility);
    if (missing.length) {
      const armsOnly = missing.every((m) => m.joint === 'wrist' || m.joint === 'elbow');
      const msg = armsOnly
        ? 'Raise both arms straight overhead'
        : `Can't see the ${missing.slice(0, 3).map((m) => m.label).join(', ')}${missing.length > 3 ? '…' : ''}`;
      checks.push(item('visible', 'Full body visible', 'fail', msg));
    } else checks.push(item('visible', 'Full body visible', 'pass', 'Whole body and raised arms visible'));

    // 3. Inside the frame with a margin
    const mX = cfg.edgeMargin * W;
    const mY = cfg.edgeMargin * H;
    const pts = visiblePoints(l, input.view, cfg.minVisibility);
    const top = pts.some((p) => p.y < mY);
    const bottom = pts.some((p) => p.y > H - mY);
    const side = pts.some((p) => p.x < mX || p.x > W - mX);
    if (top || bottom) checks.push(item('margin', 'Inside the frame', 'fail',
      top && bottom ? 'Move the phone farther away' : top ? 'Hands are cut off at the top: move the phone farther away' : 'Feet are cut off at the bottom: move the phone farther away'));
    else if (side) checks.push(item('margin', 'Inside the frame', 'fail', 'Participant is at the edge: move to the centre'));
    else checks.push(item('margin', 'Inside the frame', 'pass', 'Clear margin on all sides'));

    // 4. Size (distance)
    const box = bodyBox(l, pts);
    const frac = (box.maxY - box.minY) / H;
    if (frac < cfg.minBodyHeight) checks.push(item('size', 'Distance', 'fail', 'Too far: move the phone closer'));
    else if (frac > cfg.maxBodyHeight) checks.push(item('size', 'Distance', 'fail', 'Too close: move the phone farther away'));
    else checks.push(item('size', 'Distance', 'pass', 'Good distance'));

    // 5. Centred
    const cx = (box.minX + box.maxX) / 2 / W;
    if (Math.abs(cx - 0.5) > cfg.centreBand / 2) checks.push(item('centre', 'Centred', 'fail', 'Move the participant to the centre of the frame'));
    else checks.push(item('centre', 'Centred', 'pass', 'Centred'));

    // 6. Correct view
    const g = classifyView(l, cfg.sideMaxWidthRatio, cfg.frontMinWidthRatio);
    if (input.view === 'side') {
      checks.push(g.view === 'side'
        ? item('view', 'Side-on to the camera', 'pass', 'Side view')
        : item('view', 'Side-on to the camera', 'fail', 'Turn the participant side-on to the camera'));
    } else {
      checks.push(g.view === 'front'
        ? item('view', 'Facing the camera', 'pass', 'Front view')
        : item('view', 'Facing the camera', 'fail', 'Ask the participant to face the camera'));
    }
  } else {
    checks.push(unknown('visible', 'Full body visible'), unknown('margin', 'Inside the frame'), unknown('size', 'Distance'),
      unknown('centre', 'Centred'), unknown('view', input.view === 'side' ? 'Side-on to the camera' : 'Facing the camera'));
  }

  // 7. Phone level (blocking only when the sensor is available)
  if (!input.tilt) checks.push(item('level', 'Phone level', 'unknown', 'No tilt sensor: check the stand is level by eye', false));
  else if (Math.abs(input.tilt.rollDeg) > cfg.maxRollDeg) checks.push(item('level', 'Phone level', 'fail', 'The phone is tilted sideways: straighten it'));
  else if (Math.abs(input.tilt.pitchDeg) > cfg.maxPitchDeg) checks.push(item('level', 'Phone level', 'fail', 'The phone leans forward or back: make it upright'));
  else checks.push(item('level', 'Phone level', 'pass', 'Phone is level'));

  // 8. Phone still
  if (input.motionStd === null) checks.push(item('still', 'Phone still', 'unknown', 'No motion sensor', false));
  else if (input.motionStd > cfg.maxMotionStd) checks.push(item('still', 'Phone still', 'fail', 'Keep the phone still on the stand'));
  else checks.push(item('still', 'Phone still', 'pass', 'Phone is still'));

  // 9. Lighting (advisory)
  const lt = input.lighting;
  if (!lt) checks.push(item('light', 'Lighting', 'unknown', 'Checking light', false));
  else if (lt.mean < cfg.minBrightness) checks.push(item('light', 'Lighting', 'warn', 'The room is dark: add light', false));
  else if (lt.background - lt.person > cfg.maxBacklightDiff) checks.push(item('light', 'Lighting', 'warn', 'Bright light behind the participant: avoid windows behind them', false));
  else checks.push(item('light', 'Lighting', 'pass', 'Lighting OK', false));

  const blocking = checks.filter((c) => c.blocking);
  const allBlockingPass = blocking.every((c) => c.status === 'pass');
  const firstBlocking = blocking.find((c) => c.status !== 'pass');
  const firstWarn = checks.find((c) => c.status === 'warn');
  const instruction = firstBlocking
    ? firstBlocking.message
    : firstWarn
      ? `Ready · ${firstWarn.message}`
      : 'Ready to record';
  return { checks, allBlockingPass, instruction };
}

/** Holds a check's displayed status until a new status has persisted for debounceMs (no flicker). */
export class CheckDebouncer {
  private shown = new Map<string, { status: CheckStatus; message: string }>();
  private pending = new Map<string, { status: CheckStatus; message: string; since: number }>();

  constructor(private debounceMs: number) {}

  update(checks: CheckItem[], nowMs: number): CheckItem[] {
    return checks.map((c) => {
      const shown = this.shown.get(c.id);
      if (!shown) {
        this.shown.set(c.id, { status: c.status, message: c.message });
        return c;
      }
      if (shown.status === c.status) {
        shown.message = c.message;
        this.pending.delete(c.id);
        return c;
      }
      const p = this.pending.get(c.id);
      if (!p || p.status !== c.status) {
        this.pending.set(c.id, { status: c.status, message: c.message, since: nowMs });
        return { ...c, status: shown.status, message: shown.message };
      }
      if (nowMs - p.since >= this.debounceMs) {
        this.shown.set(c.id, { status: c.status, message: c.message });
        this.pending.delete(c.id);
        return c;
      }
      return { ...c, status: shown.status, message: shown.message };
    });
  }
}

/** Ready once every blocking check has passed continuously for holdMs. */
export class ReadyTracker {
  private since: number | null = null;
  constructor(private holdMs: number) {}
  update(allPass: boolean, nowMs: number): { ready: boolean; progress: number } {
    if (!allPass) {
      this.since = null;
      return { ready: false, progress: 0 };
    }
    if (this.since === null) this.since = nowMs;
    const p = Math.min(1, (nowMs - this.since) / this.holdMs);
    return { ready: p >= 1, progress: p };
  }
  reset() {
    this.since = null;
  }
}

// Canvas drawing of the skeleton and framing guides (pixel landmarks).
import type { Landmark } from '../types/pose';
import { BONES } from '../pose/landmark-ids';

/** Body joints drawn as dots: shoulders, elbows, wrists, hips, knees, ankles, heels, toes (no face or fingers). */
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

/**
 * Clean white skeleton: thin glowing lines and white joint dots with a soft halo.
 * Scales with the smaller side of the frame so it looks the same on portrait, landscape and 4K video.
 */
export function drawSkeleton(ctx: CanvasRenderingContext2D, l: Landmark[], opts: { minVis?: number; scale?: number } = {}): void {
  const minVis = opts.minVis ?? 0.3;
  const s = opts.scale ?? Math.max(1, Math.min(ctx.canvas.width, ctx.canvas.height) / 540);
  const seen = (k: number) => l[k] && l[k].v >= minVis;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Lines: thin white with a soft white glow
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.2 * s;
  ctx.shadowColor = 'rgba(255,255,255,0.55)';
  ctx.shadowBlur = 6 * s;
  ctx.beginPath();
  for (const [a, b] of BONES) {
    if (!seen(a) || !seen(b)) continue;
    ctx.moveTo(l[a].x, l[a].y);
    ctx.lineTo(l[b].x, l[b].y);
  }
  ctx.stroke();

  // Joints: faint halo, then a solid white dot with a light shadow so it reads on pale walls too
  for (const k of JOINTS) {
    if (!seen(k)) continue;
    const { x, y } = l[k];
    const estimated = l[k].flag === 'interp';
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, 8.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 4 * s;
    ctx.fillStyle = estimated ? 'rgba(255,255,255,0.6)' : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, 5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Safe-area guide: dashed margin box and a centre line. */
export function drawGuides(ctx: CanvasRenderingContext2D, margin: number, ok: boolean): void {
  const { width: W, height: H } = ctx.canvas;
  const s = Math.max(1, Math.min(W, H) / 540);
  ctx.save();
  ctx.setLineDash([12 * s, 10 * s]);
  ctx.lineWidth = 2 * s;
  ctx.strokeStyle = ok ? 'rgba(61,242,160,0.9)' : 'rgba(255,255,255,0.45)';
  ctx.strokeRect(margin * W, margin * H, W * (1 - 2 * margin), H * (1 - 2 * margin));
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(W / 2, margin * H);
  ctx.lineTo(W / 2, H * (1 - margin));
  ctx.stroke();
  ctx.restore();
}

/** Draws a frame image with its skeleton into a new canvas. */
export function annotateFrame(frame: HTMLCanvasElement, l: Landmark[] | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = frame.width;
  c.height = frame.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(frame, 0, 0);
  if (l) drawSkeleton(ctx, l);
  return c;
}

// Module 10: draws a measurement's overlay on its video frame in reference-sheet style
// (red = angles, teal = offsets, white dashed = reference lines). Browser (canvas) code.
import type { Landmark, Point } from '../types/pose';
import type { Reading, Shape, ShapeColor } from '../types/measurement';

/** Main colour of each kind of line: red = angles, teal = offsets, white = reference lines. */
export const COLORS: Record<ShapeColor, string> = {
  angle: '#FF4D4D',
  offset: '#2EE6D6',
  ref: '#FFFFFF',
};
/** Soft glow around each line (same hue). */
const GLOW: Record<ShapeColor, string> = {
  angle: 'rgba(255,77,77,0.9)',
  offset: 'rgba(46,230,214,0.9)',
  ref: 'rgba(255,255,255,0.55)',
};
/** Bright thin core on top of each line, which gives the "shining" look. */
const CORE: Record<ShapeColor, string> = {
  angle: '#FFD2CE',
  offset: '#D2FFFB',
  ref: '#FFFFFF',
};
/** Label text colour per kind. */
const LABEL: Record<ShapeColor, string> = {
  angle: '#FFB3AD',
  offset: '#9BFFF6',
  ref: '#FFFFFF',
};

/** Crop box around the body and the overlay, with padding, clamped to the frame. */
export function cropBox(l: Landmark[] | null, overlay: Shape[], W: number, H: number): { x: number; y: number; w: number; h: number } {
  const pts: Point[] = [];
  if (l) for (let k = 11; k < l.length; k++) if (l[k].v > 0.3) pts.push(l[k]);
  if (l && l[0].v > 0.3) pts.push(l[0]);
  for (const s of overlay) {
    if (s.type === 'segment') pts.push(s.a, s.b);
    else if (s.type === 'arc') pts.push(s.center);
    else pts.push(s.p);
  }
  if (pts.length === 0) return { x: 0, y: 0, w: W, h: H };
  let x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x));
  let y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
  const pad = 0.12 * Math.max(x1 - x0, y1 - y0);
  x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  // Aim for a 3:4 portrait box.
  const h = y1 - y0, w = x1 - x0;
  if (w < h * 0.75) { const d = (h * 0.75 - w) / 2; x0 -= d; x1 += d; }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function drawArc(ctx: CanvasRenderingContext2D, c: Point, from: Point, to: Point, r: number) {
  const a1 = Math.atan2(from.y - c.y, from.x - c.x);
  const a2 = Math.atan2(to.y - c.y, to.x - c.x);
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, a1, a1 + d, d < 0);
  ctx.stroke();
}

function strokeShape(ctx: CanvasRenderingContext2D, s: Shape, scale: number) {
  if (s.type === 'segment') {
    ctx.beginPath();
    ctx.moveTo(s.a.x, s.a.y);
    ctx.lineTo(s.b.x, s.b.y);
    ctx.stroke();
  } else if (s.type === 'arc') {
    drawArc(ctx, s.center, s.from, s.to, 46 * scale);
  }
}

/**
 * Glowing measurement lines: a coloured line with a soft glow of the same colour, then a thin bright
 * core on top. Reference lines are dashed white with a light glow. Joint dots are white with a coloured glow.
 */
export function drawOverlay(ctx: CanvasRenderingContext2D, shapes: Shape[], scale: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lines = shapes.filter((s) => s.type === 'segment' || s.type === 'arc');

  // 1) Dashed reference lines (white, light glow)
  for (const s of lines) {
    if (!(s.type === 'segment' && s.dashed)) continue;
    ctx.setLineDash([10 * scale, 8 * scale]);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2 * scale;
    ctx.shadowColor = GLOW.ref;
    ctx.shadowBlur = 6 * scale;
    strokeShape(ctx, s, scale);
  }
  ctx.setLineDash([]);

  // 2) Solid measurement lines and arcs: coloured glow pass, then a bright core
  const solid = lines.filter((s) => !(s.type === 'segment' && s.dashed));
  for (const s of solid) {
    ctx.strokeStyle = COLORS[s.color];
    ctx.lineWidth = 4 * scale;
    ctx.shadowColor = GLOW[s.color];
    ctx.shadowBlur = 18 * scale;
    strokeShape(ctx, s, scale);
    strokeShape(ctx, s, scale); // second pass strengthens the glow
  }
  ctx.shadowBlur = 0;
  for (const s of solid) {
    ctx.strokeStyle = CORE[s.color];
    ctx.lineWidth = 1.5 * scale;
    strokeShape(ctx, s, scale);
  }
  // Joint dots: the ends of every solid measurement line (e.g. hip, knee, ankle for knee flexion),
  // plus any explicit points. Dashed reference lines get no dots.
  const dots: Extract<Shape, { type: 'point' }>[] = [];
  const seen = new Set<string>();
  const addDot = (p: Point, color: ShapeColor) => {
    const key = `${Math.round(p.x)},${Math.round(p.y)}`;
    if (seen.has(key)) return;
    seen.add(key);
    dots.push({ type: 'point', p, color });
  };
  for (const s of shapes) {
    if (s.type === 'segment' && !s.dashed && s.color !== 'ref') { addDot(s.a, s.color); addDot(s.b, s.color); }
    if (s.type === 'point') addDot(s.p, s.color);
  }
  for (const s of dots) {
    // Faint coloured halo, then a white dot with a coloured glow
    ctx.shadowBlur = 0;
    ctx.fillStyle = s.color === 'angle' ? 'rgba(255,77,77,0.28)' : s.color === 'offset' ? 'rgba(46,230,214,0.28)' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(s.p.x, s.p.y, 10 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = GLOW[s.color];
    ctx.shadowBlur = 10 * scale;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(s.p.x, s.p.y, 5.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Value labels: dark rounded pill with tinted text
  ctx.font = `700 ${Math.round(22 * scale)}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  for (const s of shapes) {
    if (s.type !== 'label') continue;
    const w = ctx.measureText(s.text).width;
    const x = s.anchor === 'end' ? s.p.x - 40 * scale - w : s.p.x + 40 * scale;
    const y = s.p.y;
    const bx = x - 9 * scale, by = y - 17 * scale, bw = w + 18 * scale, bh = 34 * scale;
    ctx.fillStyle = 'rgba(12,20,18,0.82)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, bh, 10 * scale);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.strokeStyle = COLORS[s.color];
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.2 * scale;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = LABEL[s.color];
    ctx.fillText(s.text, x, y);
  }
  ctx.restore();
}

const toJpeg = (c: HTMLCanvasElement, q = 0.85) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Image encoding failed'))), 'image/jpeg', q));

/**
 * Annotated crop (for the report) and the raw full frame (for the Kinovea reviewer) of one reading.
 * The image is the participant's own video frame; only this measurement's lines and joint points are
 * drawn on it, reference-sheet style (no full-body skeleton). Landmarks are used only to frame the crop.
 * @param frame the decoded frame of the ORIGINAL kept video at reading.tMs
 */
export async function renderReadingImages(frame: HTMLCanvasElement, reading: Reading, landmarks: Landmark[] | null): Promise<{ annotated: Blob; raw: Blob }> {
  const W = frame.width, H = frame.height;
  const box = cropBox(landmarks, reading.overlay, W, H);
  // 600–900 px tall: small crops (low-res or distant video) are scaled up so lines and labels stay crisp.
  const outH = Math.max(600, Math.min(900, Math.round(box.h)));
  const k = outH / box.h;
  const c = document.createElement('canvas');
  c.width = Math.round(box.w * k);
  c.height = outH;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(frame, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
  ctx.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
  // Drawing happens in source pixels; keep line width and text size constant relative to the output image.
  const scale = c.height / 900 / k;
  drawOverlay(ctx, reading.overlay, scale);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { annotated: await toJpeg(c), raw: await toJpeg(frame, 0.92) };
}

import { describe, expect, it } from 'vitest';
import { parseMoov } from '../../src/pose/mp4-info';

/** Builds a minimal moov box with one track: handler, mdhd (timescale/duration) and stsz (sample count). */
function box(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, out.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
function moov(handler: string, timescale: number, duration: number, frames: number) {
  const hdlr = new Uint8Array(24);
  for (let i = 0; i < 4; i++) hdlr[8 + i] = handler.charCodeAt(i);
  const mdhd = new Uint8Array(24);
  const mv = new DataView(mdhd.buffer);
  mv.setUint32(12, timescale);
  mv.setUint32(16, duration);
  const stsz = new Uint8Array(12);
  new DataView(stsz.buffer).setUint32(8, frames);
  const stbl = box('stbl', box('stsz', stsz));
  const mdia = box('mdia', cat(box('hdlr', hdlr), box('mdhd', mdhd), box('minf', stbl)));
  return box('moov', box('trak', mdia));
}

describe('MP4 header frame rate', () => {
  it('reads 29.97 fps (495 frames in 16.517 s)', () => {
    const m = moov('vide', 30000, 495495, 495);
    const info = parseMoov(new DataView(m.buffer))!;
    expect(info.frames).toBe(495);
    expect(info.fps).toBeCloseTo(29.97, 2);
  });
  it('reads 25 fps', () => {
    const m = moov('vide', 12800, 173056, 338);
    expect(parseMoov(new DataView(m.buffer))!.fps).toBe(25);
  });
  it('ignores audio tracks and non-moov data', () => {
    expect(parseMoov(new DataView(moov('soun', 48000, 48000, 47).buffer))).toBeNull();
    expect(parseMoov(new DataView(new Uint8Array(16).buffer))).toBeNull();
  });
});

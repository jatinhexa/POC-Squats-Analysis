// Reads the video track's frame count and duration from an MP4 / MOV (ISO BMFF) file's 'moov' box,
// so uploaded files get their real frame rate (frame numbers in the report depend on it).
// parseMoov is pure (tested); readMp4Info reads only the box headers and the moov box from the Blob.

export interface Mp4VideoInfo {
  frames: number;
  seconds: number;
  fps: number;
}

interface Box {
  type: string;
  start: number;
  hdr: number;
  end: number;
}

function boxesIn(v: DataView, start: number, end: number): Box[] {
  const out: Box[] = [];
  let p = start;
  while (p + 8 <= end) {
    let len = v.getUint32(p);
    const type = String.fromCharCode(v.getUint8(p + 4), v.getUint8(p + 5), v.getUint8(p + 6), v.getUint8(p + 7));
    let hdr = 8;
    if (len === 1) {
      len = Number(v.getBigUint64(p + 8));
      hdr = 16;
    }
    if (len === 0) len = end - p;
    if (len < 8) break;
    out.push({ type, start: p, hdr, end: Math.min(end, p + len) });
    p += len;
  }
  return out;
}

const child = (v: DataView, b: Box, type: string) => boxesIn(v, b.start + b.hdr, b.end).find((x) => x.type === type);

/** @param v DataView over the whole 'moov' box (including its header) */
export function parseMoov(v: DataView): Mp4VideoInfo | null {
  const moov = boxesIn(v, 0, v.byteLength).find((b) => b.type === 'moov');
  if (!moov) return null;
  for (const trak of boxesIn(v, moov.start + moov.hdr, moov.end).filter((b) => b.type === 'trak')) {
    const mdia = child(v, trak, 'mdia');
    if (!mdia) continue;
    const hdlr = child(v, mdia, 'hdlr');
    if (!hdlr) continue;
    const h = hdlr.start + hdlr.hdr + 8;
    const handler = String.fromCharCode(v.getUint8(h), v.getUint8(h + 1), v.getUint8(h + 2), v.getUint8(h + 3));
    if (handler !== 'vide') continue;
    const mdhd = child(v, mdia, 'mdhd');
    const stbl = (() => {
      const minf = child(v, mdia, 'minf');
      return minf ? child(v, minf, 'stbl') : undefined;
    })();
    const stsz = stbl ? child(v, stbl, 'stsz') ?? child(v, stbl, 'stz2') : undefined;
    if (!mdhd || !stsz) continue;
    const m = mdhd.start + mdhd.hdr;
    const version = v.getUint8(m);
    const timescale = version === 1 ? v.getUint32(m + 20) : v.getUint32(m + 12);
    const duration = version === 1 ? Number(v.getBigUint64(m + 24)) : v.getUint32(m + 16);
    const frames = v.getUint32(stsz.start + stsz.hdr + 8);
    const seconds = timescale > 0 ? duration / timescale : 0;
    if (!(seconds > 0) || frames <= 0) continue;
    return { frames, seconds, fps: Math.round((frames / seconds) * 100) / 100 };
  }
  return null;
}

/** Finds the top-level 'moov' box in a (possibly large) file and parses it. Null if not MP4/MOV. */
export async function readMp4Info(file: Blob): Promise<Mp4VideoInfo | null> {
  let p = 0;
  for (let guard = 0; guard < 64 && p + 8 <= file.size; guard++) {
    const head = new DataView(await file.slice(p, p + 16).arrayBuffer());
    let len = head.getUint32(0);
    const type = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
    if (len === 1 && head.byteLength >= 16) len = Number(head.getBigUint64(8));
    if (len === 0) len = file.size - p;
    if (len < 8) return null;
    if (type === 'moov') {
      if (len > 64e6) return null; // implausible
      return parseMoov(new DataView(await file.slice(p, p + len).arrayBuffer()));
    }
    p += len;
  }
  return null;
}

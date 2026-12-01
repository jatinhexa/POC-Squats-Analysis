// Downloads the MediaPipe pose landmarker models (Google's official model bucket) into public/models
// so the app serves them itself. Skips files that already exist.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dest = resolve(root, 'public/models');
// lite = live framing, full = frame-by-frame analysis. Add heavy for accuracy tests: `npm run models -- heavy`
const MODELS = ['lite', 'full', ...process.argv.slice(2).filter((a) => a === 'heavy')];
const url = (k) =>
  `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${k}/float16/1/pose_landmarker_${k}.task`;

mkdirSync(dest, { recursive: true });
for (const k of MODELS) {
  const file = resolve(dest, `pose_landmarker_${k}.task`);
  if (existsSync(file)) continue;
  process.stdout.write(`[fetch-models] downloading ${k} ... `);
  try {
    const res = await fetch(url(k));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(file, buf);
    console.log(`${(buf.length / 1e6).toFixed(1)} MB`);
  } catch (err) {
    // Not fatal: the app falls back to Google's hosted model URL at runtime.
    console.log(`failed (${err.message}); the app will use the hosted model URL instead`);
  }
}

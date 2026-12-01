import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import type { PoseTrack } from '../../src/types/pose';
import { cleanTrack } from '../../src/pose/clean-track';
import { analyzeMovement } from '../../src/movement/analyze-movement';
import { combineReport, measureAll } from '../../src/results/combine';
import { reportToCsv } from '../../src/report/csv-export';
import { buildKinoveaPack } from '../../src/report/kinovea-pack';
import { fileStem, fmtStamp, whereText } from '../../src/report/format';
import { pdfText } from '../../src/report/pdf-export';
import { squat, synthTrack } from '../fixtures/synthetic';

const ctx = (t: PoseTrack) => {
  const { clean } = cleanTrack(t);
  return { track: clean, movement: analyzeMovement(clean), fps: 30 };
};
const report = combineReport({
  participantCode: 'P,012',
  assessmentDate: new Date(2026, 10, 30, 14, 5).getTime(),
  readings: measureAll(ctx(synthTrack({ view: 'side', segments: squat() })), ctx(synthTrack({ view: 'front', segments: squat() }))),
  views: {
    side: { attemptId: 'a', attemptNo: 2, fps: 30, width: 1080, height: 1920, model: 'full', delegate: 'GPU', frames: 132, flags: [], qualityVerdict: 'pass' },
  },
});

describe('Module 12: CSV export', () => {
  const csv = reportToCsv(report, { side: 'P012_side_attempt2.mp4', front: 'P012_front_attempt1.mp4' });
  const lines = csv.trim().split('\r\n');

  it('header starts with the Kinovea template columns, one row per measurement', () => {
    expect(lines[0].startsWith('clip,view,measurement,timestamp_ms,frame,')).toBe(true);
    expect(lines).toHaveLength(11);
    expect(lines[1].startsWith('P012_side_attempt2.mp4,side,kneeFlexion,')).toBe(true);
    expect(lines[8].startsWith('P012_front_attempt1.mp4,front,pelvisShift,')).toBe(true);
  });

  it('quotes cells with commas', () => {
    expect(csv).toContain('"P,012"');
  });
});

describe('Module 12: Kinovea pack', () => {
  it('zips videos, frames, CSV, JSON and README under one folder', async () => {
    const img = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    const images = { kneeFlexion: { annotated: img, raw: img } };
    const zip = await buildKinoveaPack(report, images, [{ view: 'side', name: 'side.mp4', blob: new Blob([new Uint8Array([9, 9])]) }]);
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    const stem = fileStem(report);
    expect(Object.keys(files).filter((k) => !k.endsWith('/')).sort()).toEqual([
      `${stem}/README.txt`,
      `${stem}/frames/01_kneeFlexion_annotated.jpg`,
      `${stem}/frames/01_kneeFlexion_raw.jpg`,
      `${stem}/readings.csv`,
      `${stem}/report.json`,
      `${stem}/videos/side.mp4`,
    ]);
    expect(strFromU8(files[`${stem}/readings.csv`])).toContain('side.mp4,side,kneeFlexion');
    expect(JSON.parse(strFromU8(files[`${stem}/report.json`])).readings).toHaveLength(10);
  });
});

describe('formatting', () => {
  it('timestamps, file stems and "where" text', () => {
    expect(fmtStamp(2300)).toBe('00:02.300');
    expect(fmtStamp(65_432)).toBe('01:05.432');
    expect(fileStem(report)).toBe('P_012_20261130-1405');
    const knee = report.readings[0];
    expect(whereText(knee, report)).toMatch(/^Side view · Attempt 2 · 00:0\d\.\d{3} · frame \d+$/);
  });
  it('PDF text is Latin-1 safe', () => {
    expect(pdfText('134–150° · “ok” ≥ 5')).toBe('134-150° · "ok" >= 5');
  });
});

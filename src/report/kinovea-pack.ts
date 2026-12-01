// Module 12: one zip for the Kinovea reviewer: both original videos (unchanged), the raw and annotated
// frame for every measurement, the readings CSV and the report JSON.
import { zipSync, strToU8, type Zippable } from 'fflate';
import type { AssessmentReport, ReportImages } from '../types/report';
import { reportToCsv } from './csv-export';
import { fileStem, fmtStamp } from './format';

export interface PackVideo {
  view: 'side' | 'front';
  name: string;
  blob: Blob;
}

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

export function packReadme(report: AssessmentReport, videos: PackVideo[]): string {
  const lines = [
    'HexaCoder Technologies - Overhead squat POC - Kinovea validation pack',
    `Participant: ${report.participantCode}   Assessment: ${new Date(report.assessmentDate).toISOString()}`,
    '',
    'videos/   original recordings, exactly as recorded (open these in Kinovea)',
    'frames/   for each measurement: <n>_<id>_raw.jpg (the exact frame the app measured) and _annotated.jpg (with the lines)',
    'readings.csv   the app readings; first columns match validation/kinovea/template.csv',
    'report.json    full report data',
    '',
    'Measured frames:',
    ...report.readings.map((r) =>
      `  ${String(r.n).padStart(2, '0')} ${r.name.padEnd(30)} ${r.view.padEnd(5)} ${r.tMs === null ? 'not measured' : `${fmtStamp(r.tMs)}  frame ${r.frameNo}`}   ${r.display}`,
    ),
    '',
    'Videos: ' + videos.map((v) => `${v.view}=${v.name}`).join(', '),
    'Coordinates are 2D image pixels; angles are measured against the image vertical/horizontal, as in Kinovea.',
  ];
  return lines.join('\r\n') + '\r\n';
}

export async function buildKinoveaPack(report: AssessmentReport, images: ReportImages, videos: PackVideo[]): Promise<Blob> {
  const stem = fileStem(report);
  const files: Zippable = {};
  const clipNames: { side?: string; front?: string } = {};
  for (const v of videos) {
    files[`videos/${v.name}`] = [await bytes(v.blob), { level: 0 }]; // already compressed: store only
    clipNames[v.view] = v.name;
  }
  for (const r of report.readings) {
    const img = images[r.id];
    if (!img) continue;
    const base = `frames/${String(r.n).padStart(2, '0')}_${r.id}`;
    files[`${base}_raw.jpg`] = [await bytes(img.raw), { level: 0 }];
    files[`${base}_annotated.jpg`] = [await bytes(img.annotated), { level: 0 }];
  }
  files['readings.csv'] = strToU8(reportToCsv(report, clipNames));
  files['report.json'] = strToU8(JSON.stringify(report, null, 2));
  files['README.txt'] = strToU8(packReadme(report, videos));
  const zipped = zipSync({ [stem]: files });
  return new Blob([zipped as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

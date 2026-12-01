// Module 12: PDF report (A4). Page 1 = summary in the layout of the client's sample report; then a detail
// card for every measurement (annotated frame, reading, band/rule, verdict, view · attempt · time · frame,
// interpretation); last page = data quality and setup.
import { jsPDF } from 'jspdf';
import type { AssessmentReport, EvaluatedReading, ReportImages } from '../types/report';
import { REPORT_CONFIG } from '../config/report';
import { fmtDate, tableNote, verdictTone, whereText } from './format';

const C = {
  dark: '#12463b',
  accent: '#1d7a5f',
  text: '#1b2b27',
  grey: '#5f6b68',
  light: '#f1f5f3',
  line: '#d9e2de',
  onDark: '#d7ece4',
};
const PILL = {
  good: { bg: '#e3f1ea', fg: '#1d6b4f' },
  bad: { bg: '#fbeadf', fg: '#9a4a12' },
  neutral: { bg: '#eef1f4', fg: '#4a5560' },
  missing: { bg: '#f1f1f1', fg: '#777777' },
};
const PAGE_W = 210;
const PAGE_H = 297;
const M = 14;
const CONTENT_W = PAGE_W - 2 * M;

/** Standard PDF fonts are Latin-1 only: map typographic characters, drop anything else. */
export function pdfText(s: string): string {
  return s
    .replace(/[–—−]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[^\x00-\xFF]/g, '');
}

interface Img {
  data: string;
  w: number;
  h: number;
}

async function loadImg(blob: Blob | undefined): Promise<Img | null> {
  if (!blob) return null;
  const data = await new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
  const bmp = await createImageBitmap(blob);
  const out = { data, w: bmp.width, h: bmp.height };
  bmp.close();
  return out;
}

export async function buildPdf(report: AssessmentReport, images: ReportImages): Promise<Blob> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const imgs = new Map<string, Img | null>();
  for (const r of report.readings) imgs.set(r.id, await loadImg(images[r.id]?.annotated));

  const T = (s: string) => pdfText(s);
  const font = (size: number, style: 'normal' | 'bold' = 'normal', color = C.text) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(color);
  };
  const wrap = (s: string, w: number) => doc.splitTextToSize(T(s), w) as string[];
  const fitImage = (img: Img, x: number, y: number, w: number, h: number) => {
    const k = Math.min(w / img.w, h / img.h);
    const iw = img.w * k, ih = img.h * k;
    doc.addImage(img.data, 'JPEG', x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  };
  const pill = (r: EvaluatedReading, x: number, y: number, w: number) => {
    const p = PILL[verdictTone(r)];
    doc.setFillColor(p.bg);
    doc.roundedRect(x, y, w, 6, 1.5, 1.5, 'F');
    font(7.5, 'bold', p.fg);
    doc.text(T(r.verdictLabel), x + 3, y + 4.1);
  };
  const byId = (id: string) => report.readings.find((r) => r.id === id)!;

  // ---------- Page 1: summary ----------
  doc.setFillColor(C.dark);
  doc.rect(0, 0, PAGE_W, 3, 'F');
  font(8.5, 'bold', C.accent);
  doc.text(T(REPORT_CONFIG.kicker), M, 14);
  font(8, 'bold', C.grey);
  doc.text('ASSESSMENT REPORT', PAGE_W - M, 14, { align: 'right' });
  font(24, 'bold');
  doc.text(T(REPORT_CONFIG.title), M, 25);
  font(9.5, 'normal', C.grey);
  doc.text(T(`${report.participantCode}  /  ${fmtDate(report.assessmentDate)}  /  1 rep per view  /  ${REPORT_CONFIG.company}`), M, 32);

  // Score band
  const bandY = 37, bandH = 40;
  doc.setFillColor(C.dark);
  doc.roundedRect(M, bandY, CONTENT_W, bandH, 4, 4, 'F');
  font(7.5, 'bold', C.onDark);
  doc.text('MOVEMENT SCORE', M + 7, bandY + 9);
  font(34, 'bold', '#ffffff');
  const scoreText = report.score.value === null ? '--' : String(report.score.value);
  doc.text(scoreText, M + 7, bandY + 27);
  const scoreW = doc.getTextWidth(scoreText);
  font(10, 'bold', '#ffffff');
  doc.text('/ 100', M + 9 + scoreW, bandY + 27);
  font(6.5, 'normal', C.onDark);
  doc.text('Placeholder score', M + 7, bandY + 34);
  doc.setDrawColor('#3d6b60');
  doc.line(M + 52, bandY + 7, M + 52, bandY + bandH - 7);
  font(11, 'bold', '#ffffff');
  doc.text('What stood out', M + 58, bandY + 10);
  font(9, 'normal', '#ffffff');
  let sy = bandY + 16.5;
  for (const s of report.standOut) {
    for (const line of wrap(s, CONTENT_W - 64)) {
      if (sy > bandY + bandH - 7) break;
      doc.text(line, M + 58, sy);
      sy += 4.6;
    }
  }
  font(6.5, 'normal', C.onDark);
  doc.text('Placeholder score and provisional POC reference bands', M + 58, bandY + bandH - 4);

  // Key findings
  font(14, 'bold');
  doc.text('Key findings', M, 88);
  const cardW = (CONTENT_W - 8) / 3, cardY = 92, cardH = 90;
  report.keyFindings.forEach((id, i) => {
    const r = byId(id);
    const x = M + i * (cardW + 4);
    doc.setDrawColor(C.line);
    doc.setFillColor('#ffffff');
    doc.roundedRect(x, cardY, cardW, cardH, 3, 3, 'FD');
    font(8.5, 'bold');
    doc.text(wrap(r.name, cardW - 8)[0], x + 4, cardY + 7);
    // Value: largest size that fits in at most 2 lines (e.g. "Right higher by 14% of shoulder width").
    let size = 17;
    let lines: string[] = [];
    for (size = 17; size >= 9; size -= 1) {
      font(size, 'bold');
      lines = wrap(r.display, cardW - 8);
      if (lines.length === 1 || (lines.length === 2 && size <= 12)) break;
    }
    lines = lines.slice(0, 2);
    const lineH = size * 0.42;
    lines.forEach((l, li) => doc.text(l, x + 4, cardY + 16 + li * lineH));
    const extra = (lines.length - 1) * lineH;
    const img = imgs.get(id);
    if (img) fitImage(img, x + 4, cardY + 19 + extra, cardW - 8, 46 - extra);
    else {
      font(7, 'normal', C.grey);
      doc.text('No frame', x + cardW / 2, cardY + 42, { align: 'center' });
    }
    font(6, 'normal', C.grey);
    doc.text(wrap(whereText(r, report), cardW - 8), x + cardW / 2, cardY + 69, { align: 'center' });
    font(7.5, 'bold');
    // Reading-only cards: show what the reading means instead of repeating "Reading only" above the pill.
    doc.text(wrap(r.verdict === 'reading' ? tableNote(r) : r.reference, cardW - 8)[0], x + 4, cardY + 77);
    pill(r, x + 4, cardY + 80, cardW - 8);
  });

  // Other measurements table
  font(14, 'bold');
  doc.text('Other measurements', M, 193);
  font(7, 'bold', C.grey);
  doc.text('VIDEO OBSERVATIONS', PAGE_W - M, 193, { align: 'right' });
  const others = REPORT_CONFIG.order.filter((id) => !report.keyFindings.includes(id)).map(byId);
  let ty = 197;
  others.forEach((r, i) => {
    if (i % 2 === 0) {
      doc.setFillColor(C.light);
      doc.rect(M, ty, CONTENT_W, 7, 'F');
    }
    font(8.5, 'bold');
    doc.text(T(r.name), M + 3, ty + 4.8);
    font(8.5, 'bold', r.verdict === 'not-measured' ? C.grey : C.accent);
    doc.text(wrap(r.display, 62)[0], M + 64, ty + 4.8);
    font(7.5, 'normal', C.grey);
    doc.text(wrap(r.verdict === 'reading' || r.verdict === 'not-measured' ? tableNote(r) : `${r.verdictLabel} · ${tableNote(r)}`, 54)[0], M + 128, ty + 4.8);
    ty += 7;
  });

  // Recommendations / exercises
  const ry = ty + 8;
  doc.setDrawColor(C.line);
  doc.line(M, ry - 4, PAGE_W - M, ry - 4);
  const colW = CONTENT_W / 2 - 4;
  const col = (title: string, lines: string[], x: number) => {
    font(11, 'bold');
    doc.text(title, x, ry + 2);
    font(6.5, 'bold', C.accent);
    doc.text('PLACEHOLDER', x, ry + 6.5);
    font(8.5, 'normal');
    let y = ry + 11.5;
    for (const l of lines) for (const w of wrap(l, colW)) { if (y < PAGE_H - 18) { doc.text(w, x, y); y += 4.2; } }
  };
  col('Recommendations', report.recommendations, M);
  col('Suggested exercises', [report.exercises.join('  ·  '), 'Exercise selection and dosage are for coach review.'], M + CONTENT_W / 2 + 4);

  // ---------- Detail pages: 2 measurement cards per page ----------
  const detailCard = (r: EvaluatedReading, y: number) => {
    const h = 124;
    doc.setDrawColor(C.line);
    doc.roundedRect(M, y, CONTENT_W, h, 3, 3, 'S');
    const imgW = 66;
    const img = imgs.get(r.id);
    doc.setFillColor('#f4f6f5');
    doc.rect(M + 4, y + 4, imgW, h - 8, 'F');
    if (img) fitImage(img, M + 4, y + 4, imgW, h - 8);
    else {
      font(8, 'normal', C.grey);
      doc.text('No frame', M + 4 + imgW / 2, y + h / 2, { align: 'center' });
    }
    const x = M + imgW + 10, w = CONTENT_W - imgW - 14;
    let yy = y + 9;
    font(7.5, 'bold', C.accent);
    doc.text(T(`${String(r.n).padStart(2, '0')} · ${r.view.toUpperCase()} VIEW`), x, yy);
    yy += 6;
    font(13, 'bold');
    doc.text(T(r.name), x, yy);
    yy += 10;
    font(20, 'bold');
    for (const l of wrap(r.display, w)) { doc.text(l, x, yy); yy += 8; }
    pill(r, x, yy - 3, 34);
    yy += 9;
    const field = (label: string, value: string) => {
      font(7, 'bold', C.grey);
      doc.text(T(label.toUpperCase()), x, yy);
      yy += 4;
      font(8.5, 'normal');
      for (const l of wrap(value, w)) { doc.text(l, x, yy); yy += 4.1; }
      yy += 2;
    };
    field('Reference', r.reference);
    field('Interpretation', r.interpretation);
    field('Where', whereText(r, report));
    field("How it's measured", `${r.howMeasured}. Reported as: ${r.reportedAs}.`);
    const conf = r.confidence === 'ok' ? 'Normal' : `Low${r.notes.length ? ` - ${r.notes.join('; ')}` : ''}`;
    if (yy < y + h - 8) field('Confidence', conf);
  };
  const ordered = REPORT_CONFIG.order.map(byId);
  for (let i = 0; i < ordered.length; i += 2) {
    doc.addPage();
    doc.setFillColor(C.dark);
    doc.rect(0, 0, PAGE_W, 3, 'F');
    font(8.5, 'bold', C.accent);
    doc.text('MEASUREMENT DETAILS', M, 14);
    font(8, 'normal', C.grey);
    doc.text(T(`${report.participantCode} / ${fmtDate(report.assessmentDate)}`), PAGE_W - M, 14, { align: 'right' });
    detailCard(ordered[i], 20);
    if (ordered[i + 1]) detailCard(ordered[i + 1], 150);
  }

  // ---------- Last page: data quality and setup ----------
  doc.addPage();
  doc.setFillColor(C.dark);
  doc.rect(0, 0, PAGE_W, 3, 'F');
  font(8.5, 'bold', C.accent);
  doc.text('DATA QUALITY AND SETUP', M, 14);
  let qy = 24;
  const para = (title: string, lines: string[]) => {
    font(11, 'bold');
    doc.text(T(title), M, qy);
    qy += 6;
    font(8.5, 'normal');
    for (const l of lines) for (const w of wrap(l, CONTENT_W)) { doc.text(w, M, qy); qy += 4.3; }
    qy += 5;
  };
  para('Notes', report.dataNotes.length ? report.dataNotes : ['No data-quality notes: all readings were measured with normal confidence.']);
  const viewLine = (name: string, v: AssessmentReport['views']['side']) =>
    v ? `${name}: attempt ${v.attemptNo}, ${v.width}x${v.height} px, ${Math.round(v.fps)} fps, ${v.frames} frames analysed, model ${v.model} (${v.delegate}), quality check: ${v.qualityVerdict}${v.measuredSide ? `, measured side: ${v.measuredSide}` : ''}${v.flags.length ? `, notes: ${v.flags.join(', ')}` : ''}.`
      : `${name}: not analysed.`;
  para('Recordings', [viewLine('Side view', report.views.side), viewLine('Front view', report.views.front)]);
  para('Score', [report.score.note, `Scored items: ${report.score.ok} of ${report.score.scored} within band or passed.`]);
  para('Method', [
    'Body points come from MediaPipe Pose Landmarker (full model) run on every frame of the kept videos on the phone.',
    'All angles and offsets are measured in 2D image pixels against the image vertical and horizontal, the same way as a manual Kinovea measurement. Timestamps and frame numbers refer to the original videos.',
  ]);
  para('About this report', REPORT_CONFIG.footer);

  // Footer + page numbers
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(C.line);
    doc.line(M, PAGE_H - 14, PAGE_W - M, PAGE_H - 14);
    font(6.5, 'normal', C.grey);
    doc.text(T(`${REPORT_CONFIG.company} · Overhead squat POC · ${report.participantCode} · Score, bands and recommendations are placeholders pending validation`), M, PAGE_H - 9);
    font(7.5, 'bold', C.grey);
    doc.text(`${String(p).padStart(2, '0')} / ${String(pages).padStart(2, '0')}`, PAGE_W - M, PAGE_H - 9, { align: 'right' });
  }
  return doc.output('blob');
}

// Typed access to reference-bands.json (the JSON is the editable source).
import raw from './reference-bands.json';
import type { MeasurementId } from './measurement-spec';

export interface BandRef {
  type: 'band';
  min: number;
  max: number;
  unit: string;
  interpretation: { below: string; within: string; above: string };
}
export interface PassFailRef {
  type: 'passFail';
  rule: string;
  interpretation: { pass: string; fail: string };
}
export interface ReadingOnlyRef {
  type: 'readingOnly';
  interpretation: { reading: string };
}
export type ReferenceDef = BandRef | PassFailRef | ReadingOnlyRef;

export const REFERENCE_VERSION: string = raw.version;
export const REFERENCES = raw.measurements as unknown as Record<MeasurementId, ReferenceDef>;

/** Fills {placeholders} in an interpretation template. */
export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in values ? String(values[k]) : `{${k}}`));
}

export function bandVerdict(value: number, ref: BandRef): 'below' | 'within' | 'above' {
  if (value < ref.min) return 'below';
  if (value > ref.max) return 'above';
  return 'within';
}

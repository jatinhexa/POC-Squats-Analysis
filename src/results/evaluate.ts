// Module 10: compare readings with the reference bands / pass-fail rules and write the interpretation (pure).
import type { Reading } from '../types/measurement';
import type { EvaluatedReading, Verdict } from '../types/report';
import { MEASUREMENTS } from '../config/measurement-spec';
import { bandVerdict, fillTemplate, REFERENCES, type BandRef } from '../config/reference-bands';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const r = (v: number) => Math.round(v);

function referenceText(id: Reading['id']): string {
  const ref = REFERENCES[id];
  if (ref.type === 'band') return `${ref.min}–${ref.max}${ref.unit}`;
  if (ref.type === 'passFail') return ref.rule;
  return 'Reading only';
}

export function evaluateReading(reading: Reading): EvaluatedReading {
  const def = MEASUREMENTS.find((m) => m.id === reading.id)!;
  const ref = REFERENCES[reading.id];
  const base = { ...reading, n: def.n, name: def.name, howMeasured: def.howMeasured, reportedAs: def.reportedAs, reference: referenceText(reading.id) };

  if (reading.value === null) {
    return { ...base, verdict: 'not-measured', verdictLabel: 'Not measured', interpretation: reading.notes[0] ?? 'Could not be measured from this recording' };
  }

  let verdict: Verdict = 'reading';
  let verdictLabel = 'Reading only';
  let interpretation = '';

  if (ref.type === 'band') {
    verdict = bandVerdict(r(reading.value), ref as BandRef);
    verdictLabel = verdict === 'within' ? 'Within band' : verdict === 'below' ? 'Below band' : 'Above band';
    interpretation = ref.interpretation[verdict];
  } else if (ref.type === 'passFail') {
    const pass = reading.id === 'squatDepth' ? reading.value > 0 : reading.id === 'heelLift' ? reading.value === 0 : true;
    verdict = pass ? 'pass' : 'fail';
    verdictLabel = pass ? 'Pass' : 'Fail';
    interpretation = pass ? ref.interpretation.pass : ref.interpretation.fail;
  } else {
    interpretation = fillTemplate(ref.interpretation.reading, templateValues(reading));
    interpretation = readingOnlyOverride(reading) ?? interpretation;
  }
  return { ...base, verdict, verdictLabel, interpretation };
}

/** Values for the {placeholders} in reading-only templates. */
export function templateValues(reading: Reading): Record<string, string | number> {
  const e = reading.extra;
  switch (reading.id) {
    case 'torsoLean':
    case 'armDrift':
      return { value: r(reading.value ?? 0) };
    case 'pelvisShift':
      return { direction: String(e.direction ?? '') };
    case 'kneeTracking': {
      const L = Number(e.leftInwardPct ?? 0);
      const R = Number(e.rightInwardPct ?? 0);
      const inward = Math.max(L, R) > 0;
      const leftMore = inward ? L >= R : L <= R;
      return { side: leftMore ? 'Left' : 'Right', sideLower: leftMore ? 'left' : 'right', otherSide: leftMore ? 'right' : 'left', direction: inward ? 'inward' : 'outward' };
    }
    case 'wristHeight': {
      const left = String(e.higher) === 'left';
      return { side: left ? 'Left' : 'Right', sideLower: left ? 'left' : 'right', otherSide: left ? 'right' : 'left' };
    }
    default:
      return {};
  }
}

/** Plain-English wording for edge cases the templates don't cover. */
function readingOnlyOverride(reading: Reading): string | null {
  const v = reading.value ?? 0;
  switch (reading.id) {
    case 'torsoLean':
      return v < 0 ? `Torso leaned ${r(-v)}° backward from vertical at the bottom of the squat` : null;
    case 'armDrift':
      return r(v) === 0 ? 'Arms did not drift forward from the standing start' : null;
    case 'pelvisShift':
      return r(v) === 0 ? 'No visible sideways pelvis shift during the rep' : null;
    case 'kneeTracking': {
      const L = r(Number(reading.extra.leftInwardPct ?? 0));
      const R = r(Number(reading.extra.rightInwardPct ?? 0));
      if (L === R) return L === 0 ? 'Both knees stayed in line with the feet at the bottom of the squat' : `Both knees moved ${L > 0 ? 'inward' : 'outward'} equally at the bottom of the squat`;
      return null;
    }
    case 'wristHeight':
      return String(reading.extra.higher) === 'level' ? 'Both wrists were level at the bottom of the squat' : null;
    default:
      return null;
  }
}

export { cap };

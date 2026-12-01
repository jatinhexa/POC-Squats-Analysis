import { describe, expect, it } from 'vitest';
import { flowReducer, INITIAL, resumable, type FlowEvent, type FlowState } from '../../src/app/flow';

const run = (events: FlowEvent[], s: FlowState = INITIAL) => events.reduce(flowReducer, s);

describe('assessment flow', () => {
  it('side -> retry -> keep -> turn -> front -> keep -> analyse -> results', () => {
    let s = run([{ type: 'START', assessmentId: 'a1' }, { type: 'SETUP_DONE' }, { type: 'PERMISSIONS_OK' }]);
    expect(s).toMatchObject({ step: 'capture', view: 'side' });
    s = run([{ type: 'RECORDED', attemptId: 't1' }], s);
    expect(s).toMatchObject({ step: 'review', reviewAttemptId: 't1' });
    s = run([{ type: 'RETRY' }, { type: 'RECORDED', attemptId: 't2' }, { type: 'REVIEW', attemptId: 't1' }], s);
    expect(s.reviewAttemptId).toBe('t1');
    s = run([{ type: 'KEPT' }], s);
    expect(s).toMatchObject({ step: 'turn', view: 'front' });
    s = run([{ type: 'TURN_DONE' }, { type: 'RECORDED', attemptId: 't3' }, { type: 'KEPT' }], s);
    expect(s.step).toBe('analysing');
    s = run([{ type: 'ANALYSED' }], s);
    expect(s.step).toBe('results');
    expect(run([{ type: 'HOME' }], s)).toEqual(INITIAL);
  });

  it('upload: home -> upload -> analysing -> results; back from upload goes home', () => {
    let s = run([{ type: 'UPLOAD_START', assessmentId: 'u1' }]);
    expect(s).toMatchObject({ step: 'upload', assessmentId: 'u1' });
    expect(run([{ type: 'BACK' }], s)).toEqual(INITIAL);
    s = run([{ type: 'UPLOAD_DONE' }, { type: 'ANALYSED' }], s);
    expect(s.step).toBe('results');
  });

  it('ignores events that do not fit the current step', () => {
    const s = run([{ type: 'START', assessmentId: 'a1' }]);
    expect(run([{ type: 'KEPT' }, { type: 'ANALYSED' }, { type: 'RETRY' }], s)).toEqual(s);
  });

  it('back navigation', () => {
    const s = run([{ type: 'START', assessmentId: 'a1' }, { type: 'SETUP_DONE' }, { type: 'PERMISSIONS_OK' }, { type: 'RECORDED', attemptId: 't1' }]);
    expect(run([{ type: 'BACK' }], s).step).toBe('capture');
    expect(run([{ type: 'BACK' }, { type: 'BACK' }], s).step).toBe('setup');
  });

  it('after a reload the camera steps restart at the permission step', () => {
    const s: FlowState = { step: 'capture', view: 'front', assessmentId: 'a1', reviewAttemptId: null };
    expect(resumable(s)).toMatchObject({ step: 'permissions', view: 'front' });
    expect(resumable({ ...s, assessmentId: null })).toEqual(INITIAL);
  });
});

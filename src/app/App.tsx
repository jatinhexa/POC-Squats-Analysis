import { useEffect, useReducer } from 'preact/hooks';
import { flowReducer, INITIAL, loadFlow, resumable, saveFlow, type FlowState } from './flow';
import type { Assessment } from '../types/attempt';
import { listAttempts } from '../storage/assessments';
import { Home } from '../ui/screens/Home';
import { SetupGuide } from '../ui/screens/SetupGuide';
import { Permissions } from '../ui/screens/Permissions';
import { Capture } from '../ui/screens/Capture';
import { Review } from '../ui/screens/Review';
import { Turn } from '../ui/screens/Turn';
import { Analysing } from '../ui/screens/Analysing';
import { Report } from '../ui/screens/Report';
import { Upload } from '../ui/screens/Upload';

export function App() {
  const [state, dispatch] = useReducer(flowReducer, INITIAL, () => {
    const saved = loadFlow();
    return saved ? resumable(saved) : INITIAL;
  });
  useEffect(() => saveFlow(state), [state]);

  async function resume(a: Assessment) {
    if (a.source === 'uploaded') {
      const hasVideo = !!(a.kept.side || a.kept.front);
      dispatch({ type: 'RESUME', state: { step: hasVideo ? 'analysing' : 'upload', view: 'side', assessmentId: a.id, reviewAttemptId: null } });
      return;
    }
    // Continue where the assessment stands: side -> front -> analysis.
    const side = await listAttempts(a.id, 'side');
    const next: FlowState = a.kept.side
      ? a.kept.front
        ? { step: 'analysing', view: 'front', assessmentId: a.id, reviewAttemptId: null }
        : { step: 'turn', view: 'front', assessmentId: a.id, reviewAttemptId: null }
      : side.length
        ? { step: 'review', view: 'side', assessmentId: a.id, reviewAttemptId: side[side.length - 1].id }
        : { step: 'setup', view: 'side', assessmentId: a.id, reviewAttemptId: null };
    dispatch({ type: 'RESUME', state: next });
  }

  const id = state.assessmentId;

  let screen;
  switch (state.step) {
    case 'home':
      screen = (
        <Home
          onStart={(assessmentId) => dispatch({ type: 'START', assessmentId })}
          onUpload={(assessmentId) => dispatch({ type: 'UPLOAD_START', assessmentId })}
          onResume={resume}
          onOpenResults={(a) => dispatch({ type: 'OPEN_RESULTS', assessmentId: a.id })}
        />
      );
      break;
    case 'setup':
      screen = <SetupGuide onNext={() => dispatch({ type: 'SETUP_DONE' })} onBack={() => dispatch({ type: 'BACK' })} />;
      break;
    case 'permissions':
      screen = <Permissions onOk={() => dispatch({ type: 'PERMISSIONS_OK' })} onBack={() => dispatch({ type: 'BACK' })} />;
      break;
    case 'capture':
      screen = (
        <Capture
          key={state.view}
          assessmentId={id!}
          view={state.view}
          onRecorded={(attemptId) => dispatch({ type: 'RECORDED', attemptId })}
          onBack={() => dispatch({ type: 'BACK' })}
        />
      );
      break;
    case 'review':
      screen = (
        <Review
          assessmentId={id!}
          view={state.view}
          attemptId={state.reviewAttemptId!}
          onSelect={(attemptId) => dispatch({ type: 'REVIEW', attemptId })}
          onRetry={() => dispatch({ type: 'RETRY' })}
          onKept={() => dispatch({ type: 'KEPT' })}
          onBack={() => dispatch({ type: 'BACK' })}
        />
      );
      break;
    case 'upload':
      screen = <Upload assessmentId={id!} onDone={() => dispatch({ type: 'UPLOAD_DONE' })} onBack={() => dispatch({ type: 'BACK' })} />;
      break;
    case 'turn':
      screen = <Turn onNext={() => dispatch({ type: 'TURN_DONE' })} onBack={() => dispatch({ type: 'BACK' })} />;
      break;
    case 'analysing':
      screen = <Analysing assessmentId={id!} onDone={() => dispatch({ type: 'ANALYSED' })} onBack={() => dispatch({ type: 'HOME' })} />;
      break;
    case 'results':
      screen = <Report assessmentId={id!} onHome={() => dispatch({ type: 'HOME' })} />;
      break;
  }

  return (
    <>
      {screen}
      <div class="rotate-hint">Please hold the phone upright (portrait).</div>
    </>
  );
}

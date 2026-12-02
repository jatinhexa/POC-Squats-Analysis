# Development Guide

HexaCoder Technologies · Overhead Squat POC

## Requirements
- Node.js 20+ (Node 24 is installed on this machine).
- Everything else installs **inside this folder on D:**. `.npmrc` keeps the npm cache on `D:\npm-cache`.
- For phone testing: the phone and the laptop on the same Wi-Fi.

## Setup
```powershell
cd D:\Project\Repo\POC_Squats_Analysis
npm install          # also copies the MediaPipe wasm runtime into public/mediapipe/wasm
npm run models       # downloads the lite + full pose models into public/models (runs automatically before dev/build)
```
Optional, for accuracy tests: `npm run models -- heavy` downloads the heavy model (~29 MB).

## Commands
| Command | What it does |
|---|---|
| `npm run dev` | HTTPS dev server on port 5173, reachable from a phone at `https://<laptop-ip>:5173` (accept the self-signed certificate warning once) |
| `npm run dev:local` | Plain HTTP on `http://localhost:5174` for laptop-only use (the camera works on localhost) |
| `npm test` | Unit tests (Vitest, Node, no browser) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Type check + production build into `dist/` (includes models and wasm) |
| `npm run preview` | Serve the production build |

Pages:
- `/`: the assessment app.
- `/dev/debug.html`: **debug page**. Load any video file, run the full Module 7 pipeline, scrub frames with the
  skeleton, see the baseline / bottom / phases chart, and export the raw track as a test fixture.

## Testing on a phone
1. `npm run dev`, then note the laptop's Wi-Fi IP (`ipconfig`).
2. On the phone open `https://<ip>:5173` and accept the certificate warning.
3. Allow the camera and, on iPhone, motion access (the app asks on a button tap).
4. If the phone can't connect, allow Node through the Windows firewall for private networks.

## Project structure
```
src/
  app/          App shell, flow.ts (assessment state machine), analyse.ts (Module 7 orchestration),
                build-report.ts (Modules 8-10 orchestration: measure, evaluate, render frames, save)
  config/       ALL tunable numbers + text: camera, framing, quality, movement, measurement-spec,
                reference-bands.json, report.ts (key findings, score, "what stood out", placeholder recs/exercises)
  types/        pose (PoseTrack, Landmark in pixels), movement, attempt/assessment, measurement (Reading, overlay
                shapes), report
  geometry/     pure 2D maths (angles vs vertical/horizontal, distances) and stats
  capture/      camera, sensors (level/stillness), live-pose loop, framing-checks*, recorder,
                auto-stop*, quality-check*, voice        (* = pure, unit-tested)
  pose/         MediaPipe: landmarker, landmark-ids, frame-stepper, analyze-video, gaps*, smoothing*, clean-track*
  movement/     pure: signals, visibility, side-and-facing, baseline, phases, analyze-movement
  storage/      IndexedDB: assessments and attempts (videos stay on the phone)
  ui/           screens (Home, SetupGuide, Permissions, Capture, Review, Turn, Analysing, Report),
                components (incl. MovementView for detection details), draw.ts (skeleton), styles
  measurements/ pure: common.ts, side/ (7 files, Module 8), front/ (3 files, Module 9)
  results/      evaluate* (bands, pass/fail, interpretation), combine* (10 readings -> report model),
                annotate (canvas: reference-sheet style lines on the frame)          (Module 10)
  report/       format*, csv-export*, kinovea-pack*, pdf-export                       (Module 12)
dev/            debug page
tests/          unit tests + fixtures/synthetic.ts (synthetic squat tracks)
validation/     kinovea/template.csv for the reviewer (Module 13 compares against it)
docs/           scope, measurement-spec, landmark-mapping, camera-setup, kinovea-protocol, ux-flow, decisions
scripts/        copy-mediapipe.mjs, fetch-models.mjs
```

## How the pipeline works
1. **Capture** (`ui/screens/Capture.tsx`): the back camera preview runs the **lite** model ~12×/s →
   `runFramingChecks` → debounced → Ready after 1.5 s of all blocking checks passing → countdown →
   `MediaRecorder` records the original file while the lite model keeps running (live track) →
   `AutoStopDetector` stops 1 s after the participant is standing again.
2. **Quality check** (`capture/quality-check.ts`): runs the movement analysis on the live track: full body
   throughout, exactly one rep, standing start/end, correct view, one person, phone still.
3. **Attempts** are stored in IndexedDB; the trainer retries or keeps any attempt.
4. **Analysis** (`app/analyse.ts`): the **full** model on every frame of the kept video's rep window
   (`pose/frame-stepper.ts` seeks frame by frame and uses the real `mediaTime`) → pixel landmarks →
   `cleanTrack` (gap fill + Savitzky-Golay smoothing) → `analyzeMovement` (leg length, baseline, reps, bottom,
   phases, measured side, facing).
5. **Measurements** (`measurements/side`, `measurements/front`): each is a pure function
   `(track, movement, fps) → Reading` with value, display text, frame index, media time, frame number,
   confidence, notes and an overlay (lines/arcs/points/labels in pixels).
6. **Report model** (`results/evaluate.ts`, `results/combine.ts`): bands / pass-fail verdicts and one-line
   interpretations from `config/reference-bands.json`, placeholder score, "what stood out", placeholder
   recommendations and exercises from `config/report.ts`, data-quality notes.
7. **Frame images** (`results/annotate.ts`, run by `app/build-report.ts`): for every reading, the video is seeked
   to its timestamp; an annotated crop (report) and the raw full frame (Kinovea) are saved as JPEG with the assessment.
8. **Report screen** (`ui/screens/Report.tsx`): summary like the sample report + expandable detail cards for all
   10 measurements. **Downloads**: PDF (`report/pdf-export.ts`), CSV (`report/csv-export.ts`, first columns match
   `validation/kinovea/template.csv`), Kinovea pack zip (videos + raw/annotated frames + CSV + JSON + README),
   and each original video.

The report is rebuilt automatically if it is missing or `REPORT_VERSION` (in `results/combine.ts`) changes; bump
it when measurement logic changes. The report screen also has a "Rebuild report" button.

## Conventions
- Landmarks are **pixels**, y down. `geometry/angles.ts` documents every sign convention.
- Left/right = the participant's own side (MediaPipe `LEFT_*`). Back camera, never mirrored.
- Side view: a joint counts as visible if either side is (the far side is hidden). Front view: both sides.
- New logic goes in pure functions with tests; browser code stays thin.
- Thresholds: change them in `src/config/*`, never inline.

## Tuning notes (to revisit with real clips in Module 14)
- `FRAMING_CONFIG.sideMaxWidthRatio / frontMinWidthRatio`: view classification.
- `FRAMING_CONFIG.minBodyHeight / maxBodyHeight`: distance window.
- `MOVEMENT_CONFIG.repArmDrop / repEndDrop / repEndRecovered / standing*`: rep and baseline detection.
- `MOVEMENT_CONFIG.smoothingWindow`: compare raw vs smoothed against Kinovea.
- `MOVEMENT_CONFIG.analysisModel`: try `heavy` on a laptop.
- `MEASUREMENT_PARAMS.heelLiftThreshold / heelLiftMinMs`: heel-lift sensitivity.
- `REPORT_CONFIG.keyFindings / notable`: which findings are highlighted (client question Q2).

## Known limitations / to verify on real phones
- Portrait video dimensions and orientation in iPhone Safari and Android Chrome (expect width < height).
- Actual fps delivered by `getUserMedia` (60 is requested; many phones give 30).
- `MediaRecorder` container per browser (MP4 preferred; Chrome may produce WebM, which is patched with a duration).
- Analysis time per view on the mid-range test phone (target < 45 s).

# Overhead Squat POC: Implementation Plan for Modules 1–7

HexaCoder Technologies · 30 Nov 2026

## Status (30 Nov 2026)
| Module | Status | Where |
|---|---|---|
| 1 Requirement Analysis & Planning | Done (client answers pending) | `docs/scope.md`, `docs/measurement-spec.md`, `docs/decisions.md`, `src/config/measurement-spec.ts` |
| 2 Biomechanics Research & References | Done (landmark points to agree with the reviewer) | `docs/landmark-mapping.md`, `docs/kinovea-protocol.md`, `src/config/reference-bands.json`, `validation/kinovea/template.csv` |
| 3 Camera Setup & Positioning | Done (verify on 2 phones) | `docs/camera-setup.md`, `src/config/camera.ts`, `src/capture/camera.ts`, Setup guide screen |
| 4 UI/UX & Assessment Workflow | Done | `src/app/flow.ts`, `src/ui/`, `src/storage/`, `docs/ux-flow.md` |
| 5 Guided Camera Setup & Validation | Done (thresholds to tune on real clips) | `src/capture/framing-checks.ts`, `sensors.ts`, `live-pose.ts`, Capture screen |
| 6 Video Recording & Retry Management | Done | `src/capture/recorder.ts`, `auto-stop.ts`, `quality-check.ts`, Review screen |
| 7 Pose Estimation & Movement Detection | Done (tested on a phone by the user) | `src/pose/`, `src/movement/`, `src/app/analyse.ts`, Analysing screen, `dev/debug.html` |
| 8 Side-View Measurements (7) | Done | `src/measurements/side/` (one file per measurement) |
| 9 Front-View Measurements (3) | Done | `src/measurements/front/` |
| 10 Annotation & Integration | Done | `src/results/` (evaluate, combine, annotate), `src/app/build-report.ts`, `src/config/report.ts` |
| 11 Movement Assessment Report | Done | `src/ui/screens/Report.tsx` (summary like the sample + 10 detail cards) |
| 12 Report & Video Download | Done | `src/report/` (PDF, CSV, Kinovea pack zip), video downloads |
| 13–15 Validation, tuning, deployment | Not started | |

88 unit tests pass (`npm test`). Modules 8–12 were checked in the browser with a synthetic squat video; they still
need a real assessment on a phone. Known limitations: see DEVELOPMENT.md.
Implementation note: framing and recording share one **Capture** screen (they share the camera preview), so
`ui/screens/` has `Capture.tsx` instead of separate Framing/Recording screens. Phone level uses the gravity vector
from `devicemotion` (decision D15).

---

Scope of this plan: the first 7 subtasks, which take us from an empty folder to **two kept videos with frame-by-frame 2D landmarks, a standing baseline and the squat phases detected**. The measurements (8, 9), annotation (10), report (11, 12), validation (13, 14) and deployment (15) come later. This plan still fixes the folder layout and data shapes those modules will plug into.

Sources: `Overhead Squat POC Brief.pdf` (requirements, the 10 measurements, reference bands) and `HANDOFF.md` in the old repo `D:\Project\Repo\Squat-Analyzer-POC` (decisions so far).

---

## 0. Ground rules that shape every module

| Rule | Why it matters for modules 1–7 |
|---|---|
| **Measure in 2D image pixels, like Kinovea** | Module 7 must keep landmarks as **pixel coordinates** (normalised x × video width, y × video height). Computing angles on normalised 0–1 coordinates distorts every angle, because a portrait frame is not square. |
| **"True vertical" = image vertical** | Torso lean, arm drift and squat depth are measured against the image axes, so the phone must be **level** (roll within about ±2°). That makes the level check in modules 3 and 5 an accuracy requirement, not a nice-to-have. |
| **The reviewer must measure the same frame** | Every analysed frame keeps its real media timestamp (from the video file, not from a counter). Later modules will also export the raw frame image, so frame-number mismatches in Kinovea can't happen. |
| **Kept videos are stored unchanged** | The recorder's original file is what gets downloaded and loaded into Kinovea. There is no re-encode and no trimming. Analysis works on a time window inside the file. |
| **The phone never moves between views** | Side view first, then the **participant turns 90° to face the camera**. Same distance, same framing, and no re-levelling. |
| **Pure logic is separate from browser code** | Geometry, baseline, phases and quality rules are plain functions over arrays, so Vitest can test them on a laptop with fixture data and no phone. |
| **Thresholds and text live in config** | Framing limits, quality limits, phase thresholds and reference bands live in `src/config/`, and are tuned in module 14 without code changes. |
| **D: drive only** | Everything installs into the project folder on D:. `.npmrc` sets `cache=D:\npm-cache`. Node 24 is already installed (it was installed before and lives on C:); nothing new goes on C:. |

---

## 1. Requirement Analysis & Planning (Day 1)

**Goal:** turn the brief into an exact, testable spec so that no measurement is ambiguous when coding starts.

### What to produce
1. **`docs/scope.md`**: what is in and out of the POC, plus acceptance criteria. Examples: "a trainer completes side + front capture without help", "both original videos can be downloaded", "a report is produced for every completed assessment".
2. **`docs/measurement-spec.md`**: the single source of truth for modules 7–10. For each of the 10 measurements it gives:
   - the landmarks used (MediaPipe index, plus which side),
   - the formula in pixel space,
   - **which frame** it is taken on: a peak over the rep, the **bottom** frame, or the **largest change from baseline**,
   - the sign convention (forward/back, left/right, inward/outward), units and rounding (whole degrees and whole % like the sample).
3. **Shared definitions**, fixed once so every measurement uses the same meaning:

   | Term | Proposed definition |
   |---|---|
   | Standing baseline | Median landmark positions over the first still, upright window (≥ 0.5 s, knee near full extension, hip barely moving) before descent |
   | Bottom frame | Frame where the **hip midpoint is lowest** in the image (largest y), after smoothing. Used by torso lean, depth, knee tracking and wrist height |
   | Peak frames | Each "peak" measurement (knee flexion, trunk–thigh) records its **own** frame, which may differ from the bottom frame by a few frames |
   | Measured side (side view) | The leg/arm side nearest the camera, chosen automatically (higher visibility, smaller MediaPipe z) |
   | Facing direction (side view) | Which way the toes point (foot_index x vs heel x). This defines "forward" for arm drift and torso lean |
   | Left / right (front view) | **The participant's** left/right. With the back camera the image is not mirrored, so MediaPipe's LEFT_* is the participant's left (confirm with a raise-left-hand test clip) |
   | Foot centre (front view) | Midpoint of ankle, heel and foot_index x for that foot |
   | Starting stance width | Distance between the two foot centres at baseline |
   | Starting shoulder width | Distance between the two shoulders at baseline |
4. **`docs/decisions.md`**: a decision log, starting with the decisions already made (2D pixels, no backend, two MediaPipe passes, two-part report).
5. **Open questions sent to the client** on Day 1, because their answers block later modules:
   - reps per view (brief says 1, sample says 3). Build phase detection to find N reps and default to 1.
   - which 3 key findings appear on the summary page
   - landmark points the Kinovea reviewer will click (hip joint centre vs greater trochanter; ankle = lateral malleolus?)
   - acceptable error per measurement
   - hosting (our AWS or theirs) and test phone models
   - side view standard: should the participant always show their **right** side? We recommend fixing one side for consistency; the app will still handle either.

### Foundation work (same day, half a day)
- Scaffold in `D:\Project\Repo\POC_Sqauts_Analysis`: Vite + TypeScript + **Preact** (3 kB, component-based screens and report cards without React's weight), Vitest, ESLint/Prettier, `.npmrc` with cache on D:.
- Copy the MediaPipe wasm runtime and the `pose_landmarker_lite` / `pose_landmarker_full` models into `public/` so they are self-hosted. That means no CDN dependency at the gym and they are cached by CloudFront later.
- Dev HTTPS for phone testing: `@vitejs/plugin-basic-ssl` plus `vite --host`, so a phone on the same Wi-Fi can open `https://<laptop-ip>:5173`. The camera only works on HTTPS or localhost.
- Decide git: initialise this folder as the new repo and point it at the existing GitHub remote (`jatinhexa/Squat-POC`), or a new remote. Bring `.github/workflows/deploy.yml` over once `npm run build` works. *(To decide, see section 10.)*

**Done when:** the measurement spec has no "TBD" except items waiting on the client, the questions are sent, and `npm run dev` serves an empty app over HTTPS to a phone.

---

## 2. Biomechanics Research & References (Days 1–2)

**Goal:** make sure what MediaPipe calls a "hip", "knee" or "heel" lines up with what the reviewer clicks in Kinovea, and put the reference bands in config.

### What to produce
1. **`docs/landmark-mapping.md`**: MediaPipe landmark → anatomical point → expected Kinovea click point → known offset.

   | MediaPipe (index) | Anatomical meaning | Likely Kinovea point | Known issue |
   |---|---|---|---|
   | shoulder (11/12) | Shoulder joint centre (approx.) | Acromion | Small vertical offset |
   | hip (23/24) | **Hip joint centre** | Often the **greater trochanter** | A systematic offset of a few degrees on trunk–thigh and depth. Agree the definition or report the offset |
   | knee (25/26) | Knee joint centre | Lateral femoral epicondyle / joint line | Usually close |
   | ankle (27/28) | Ankle centre | Lateral malleolus | Usually close |
   | heel (29/30) | Back of heel | Calcaneus | Jittery, which is the main reason heel lift is low accuracy |
   | foot_index (31/32) | Toe tip | 5th metatarsal head or toe tip | **Must agree**, because it changes the foot axis and therefore ankle dorsiflexion |
   | wrist (15/16) | Wrist | Wrist / ulnar styloid | Fine for arm line and wrist height |

2. **`src/config/reference-bands.json`**: the 3 bands (knee flexion 134–150°, trunk–thigh 129–150° (brief 129–146°, widened Dec 2026), ankle DF excursion 39–46°), the 2 pass/fail rules (depth below horizontal, no visible heel lift), "reading only" for the other 5, and the interpretation sentence templates from the brief, e.g. `"Torso leaned {value}° forward from vertical at the bottom of the squat"`.
3. **`docs/kinovea-protocol.md`**: a short guide for the reviewer covering which frames to open (we give timestamp + frame image), which Kinovea tool to use per measurement (angle tool, line + vertical/horizontal), where to click, and how to fill in the results.
4. **`validation/kinovea/template.csv`**: columns `clip, view, measurement, timestamp_ms, frame, reviewer_value, unit, notes`. Module 13 compares it against the app's CSV later.
5. **Accuracy notes per measurement** (feeds the client answer "which are unreliable from 2D"), with the physical reason behind each:
   - **Heel lift (lowest):** at 3 m with 1080×1920 portrait video, the person is about **5 px per cm**. A 1 cm heel lift is about 5 px, which is close to MediaPipe's heel jitter. Mitigation: a lift threshold sustained over several frames, 60 fps if available, heels visible and well lit.
   - **Ankle dorsiflexion (medium–low):** the foot axis comes from two jittery, close-together points (heel, toe).
   - **Knee tracking (medium–low):** small sideways offsets, and loose clothing hides the knee.
   - **Trunk–thigh (high\*):** accurate, but the hip definition offset above applies.

**Done when:** the reviewer (or our biomechanics contact) has agreed the landmark table, and the bands file exists and is referenced by the spec.

---

## 3. Camera Setup & Positioning (Day 2, in parallel with Module 4)

**Goal:** a repeatable physical setup that the client's team can follow alone, plus the camera stream configured for measurement quality.

### 3a. Physical setup (becomes `docs/camera-setup.md` and the in-app guide screen)
Reasoning for the numbers: in an overhead squat the reach height is about **1.3 × body height** (about 2.3 m for a 1.8 m person). A typical phone main camera in portrait covers about 65° vertically. With the lens at hip height (~1 m), the frame must reach about 1.45 m above the lens and 1 m below it, with margin. That gives **about 2.3 m minimum distance**.

| Item | Requirement |
|---|---|
| Phone position | On a stand, **portrait**, **main (1×) back lens**, lens at **~1 m (hip height)** |
| Distance | **Start at 3 m** (range 2.5–4 m). The framing check tells the trainer to move closer or farther |
| Level | Roll within ±2°, pitch within ±5°. The app shows a level bubble |
| Side view | Participant's body side-on, **90° to the camera**, standing on a floor mark centred in the frame |
| Front view | The participant **turns 90° on the same floor mark** to face the camera. The phone is not touched |
| Floor marks | Tape a spot for the feet and a spot for the stand, so setups repeat across sessions |
| Space | About 4.5 m deep × 2 m wide clear area with a plain, contrasting background |
| Lighting | Even, from the front or side. No strong window behind the participant. Feet well lit |
| Clothing | Fitted shorts and top, contrasting with the background. Barefoot or flat shoes with **heels visible** |
| People | Only the participant in frame. The trainer stays behind the phone |

### 3b. Camera stream configuration (`src/capture/camera.ts`, `src/config/camera.ts`)
- `getUserMedia({ video: { facingMode: 'environment', width: {ideal: 1920}, height: {ideal: 1080}, frameRate: {ideal: 60, min: 30} }, audio: false })`.
- Read back `track.getSettings()` and store the **actual** width, height and fps with each attempt. Phones often ignore the ideal values, and the report and validation need the real ones.
- If the browser exposes `zoom`, set it to 1. If the picked lens looks like the ultra-wide (very wide field of view, curved edges), offer a camera picker from `enumerateDevices()` as a fallback.
- **Never mirror** the back-camera preview, so the screen shows exactly what the file records.
- Keep the screen on during the assessment (Screen Wake Lock API), and lock the layout to portrait where supported.

**Done when:** on two different phones (one Android Chrome, one iPhone Safari), the stream opens on the back main lens with known actual resolution and fps, and the setup guide can be followed from the doc alone.

---

## 4. UI/UX & Assessment Workflow (Days 2–3)

**Goal:** a guided flow that a trainer can run without our help, built on one explicit state machine.

### Screen flow
```
Home (new assessment, participant code only: no names or health data in the POC)
 → Setup guide (illustrated phone placement and checklist from Module 3)
 → Camera permission (+ motion-sensor permission on iPhone, which needs a button tap)
 → SIDE VIEW
     Framing (live checks, one instruction at a time)            [Module 5]
     → Ready (all checks green for 1.5 s) → tap Record → 3-2-1 voice countdown
     → Recording (auto-stops 1 s after the participant is standing again; manual Stop; 20 s safety limit)
     → Review (preview video + quality results)                   [Module 6]
         ├─ Retry → back to Framing
         └─ Keep this attempt (pick any earlier attempt from the attempts strip)
 → FRONT VIEW: "Ask the participant to turn and face the camera" → same steps
 → Analysing (progress per view: full-model frame-by-frame pass)  [Module 7]
 → Results (placeholder now; report in Modules 10–12)
```

### Design decisions
- **One state machine** (`src/app/flow.ts`) owns the assessment state: `setup → side.framing → side.recording → side.review → front.framing → … → analysing → results`. Screens only render state and send events. This keeps retry and back-navigation bugs out of the screens.
- **Voice and sound cues** through the Web Speech API: "Step back", "Ready", "3, 2, 1, go", "Done". The participant is 3 m away and can't read the screen, and the trainer may be looking at the participant.
- **One instruction at a time**, in priority order (e.g. "Only one person in frame" comes before "Step back"). A list of 6 red items at once is unusable at a glance.
- **Big touch targets**, high-contrast colours readable in a bright gym, and portrait layout only.
- **Resume after interruption:** the assessment and its attempts live in IndexedDB, so a page reload or an incoming call doesn't lose recorded attempts.
- Wireframes first (low-fidelity, 1 day), agreed with the user and boss, then built as Preact screens with stubbed data so the flow can be clicked through before the camera logic is ready.

**Done when:** the full flow can be clicked end to end on a phone with stub data, including retry, attempt choice and resume after reload.

---

## 5. Guided Camera Setup & Validation (Days 3–4)

**Goal:** before recording starts, the app confirms the setup will produce measurable video. This is the brief's "checks that the person's full body is in frame before recording starts".

### How it works
- Run the **lite** pose model live on the preview at about 10–15 inferences per second (enough for guidance, and it keeps the phone cool), with `numPoses: 2` so a second person can be detected.
- Each check returns `pass | fail | unknown` plus a message, and is debounced (it must hold for about 0.5 s before changing state) so guidance doesn't flicker.
- Ask the participant to **stand with arms raised overhead** during framing, because the frame must fit the overhead reach, not just the standing height.

| Check | Rule (starting values; all in `src/config/framing.ts`) | Blocking? |
|---|---|---|
| One person | Exactly one pose detected | Yes |
| Full body visible | Shoulders, elbows, wrists, hips, knees, ankles, heels and foot_index all with visibility ≥ 0.6 | Yes |
| Inside frame with margin | All of the above at least 4% inside every edge (wrists at the top, heels at the bottom) | Yes |
| Size | Body from wrists to heels spans 65–90% of frame height. "Step back" / "Come closer" | Yes |
| Centred | Body centre within the middle 30% of the width | Yes |
| Correct view | Side: shoulder width / torso height < ~0.35. Front: > ~0.6 (tuned on test clips) | Yes |
| Phone level | `DeviceOrientationEvent`: roll within ±2°, pitch within ±5° of upright portrait | Yes; advisory if no sensor is available or permission is denied (fall back to "use the stand's bubble level") |
| Phone still | `DeviceMotionEvent` acceleration variance below a limit over 1 s | Yes |
| Lighting | Mean brightness of a downscaled frame and of the person's bounding box; warn on too dark or strong backlight | Advisory |

- When all blocking checks pass continuously for **1.5 s**, the state goes to **Ready** and the Record button enables.
- Save a **setup snapshot** with each attempt: the check values, phone roll/pitch, and actual resolution/fps. It explains any bad result later.

**Reuse from the old demo:** MediaPipe loading with GPU → CPU fallback, the full-body gate idea, front/side detection, and drawing the skeleton on a canvas. These are rewritten in TypeScript against 2D pixels.

**Done when:** each check can be made to fail on purpose (walk out of frame, second person, tilt the phone, stand at the wrong angle) and shows the right single instruction, and a correct setup reaches Ready reliably on both test phones.

---

## 6. Video Recording & Retry Management (Days 4–5)

**Goal:** record one clean rep per view, judge it straight away, and let the trainer retry and choose the attempt to keep.

### Recording
- `MediaRecorder` on the same camera stream. Choose the container with `isTypeSupported`, **preferring MP4 (H.264)** (iPhone Safari and recent Chrome support it; Kinovea plays it reliably). Fall back to WebM (VP9/VP8).
- `videoBitsPerSecond` around 10 Mbps, so landmark detection and Kinovea have sharp frames.
- **WebM fix:** Chrome's WebM files have no duration, which breaks seeking. If WebM is used, patch the duration header after recording, otherwise frame-by-frame analysis and Kinovea seeking misbehave.
- While recording, keep running the lite model and store its landmarks with timestamps (the **live track**). It powers auto-stop and the instant quality check, and gives module 7 the approximate rep window.
- **Auto-stop:** after a descent and a return to standing is detected in the live track and the participant has held standing for 1 s. Manual Stop is always available, plus a 20 s safety limit.

### Quality check right after recording (instant, from the live track)
These catch problems that happen **during** the rep, which the framing check can't see.

| Check | Fails when |
|---|---|
| Full body throughout | Key landmarks drop below visibility or leave the frame in more than ~3% of frames, or at the bottom of the squat |
| Exactly one rep | 0 reps or 2 or more reps detected |
| Standing start | No still standing window of at least 0.5 s before the descent (no baseline possible) |
| Standing end | The recording ends before the participant is back upright |
| Correct view | The view check fails for a large part of the rep (e.g. the participant turned) |
| Phone stayed still | A motion spike during recording, or the background shifts |
| One person | A second pose appears |

Results show as green/amber/red badges with a plain reason ("Hands left the frame at 2.4 s"). **Red blocks Keep by default**, and the trainer can override with a confirmation (useful for testing).

### Attempts and retry
- Each attempt is saved to **IndexedDB** with: `id, view, blob, mimeType, recordedAt, durationMs, actual width/height/fps, setup snapshot, live track, quality result, thumbnail`.
- Review screen: preview player, quality badges, **Retry** and **Keep**. An attempts strip lets the trainer switch to and keep any earlier attempt for that view.
- Ask for persistent storage (`navigator.storage.persist()`). Up to 5 attempts per view. Unkept attempts are deleted only when the assessment is finished or discarded.
- File naming fixed now for later downloads: `<participantCode>_<yyyymmdd-hhmm>_<side|front>_attempt<n>.<mp4|webm>`.

**Early win:** build a bare recorder (camera → record → save → download) on **Day 3, before the polish**, so the first **test clips** can be recorded in week 1. Those clips unblock both the Kinovea reviewer (Module 13) and Module 7's fixtures.

**Done when:** on both test phones a trainer can record, see quality results within about 1 s, retry, choose an earlier attempt, reload the page without losing attempts, and the kept file opens and seeks correctly in Kinovea.

---

## 7. Pose Estimation & Movement Detection (Days 5–6)

**Goal:** turn each kept video into an accurate, timestamped 2D landmark track, then find the standing baseline, the bottom and the squat phases. Modules 8 and 9 compute the measurements from this.

### 7a. Frame-by-frame landmark extraction (`src/pose/`)
- Use the **full** model (more accurate than lite) on **every frame** of the kept video, in `VIDEO` running mode with increasing timestamps (it tracks between frames, so it's steadier). Make the model choice a config value; module 14 tests `heavy` on a laptop to see whether its accuracy is worth the time.
- **Frame stepping:** seek a hidden `<video>` element frame by frame. For each step, wait for `requestVideoFrameCallback`, take its **`mediaTime`** as the frame's true timestamp, draw the frame to a canvas and run the landmarker. Skip duplicates if the same `mediaTime` comes back twice.
  - Why not just play the video: playback drops frames whenever inference is slower than real time.
  - Why `mediaTime`: phone recordings often have a variable frame rate, so `frame × 1/fps` drifts. The real timestamp is what the reviewer seeks to.
  - Cost: a 6–8 s clip at 30 fps is 180–240 frames at roughly 100–200 ms each on a mid-range phone, so **about 20–45 s per view**, shown with a progress bar. To save time, run the full model only inside the rep window (from the live track) plus 1 s on each side.
- Store per frame: `index, mediaTimeMs, landmarks[33] {x_px, y_px, z, visibility}` with **x and y converted to pixels** using the video's actual width and height. Also store the video dimensions and orientation. Check on day one that portrait videos report rotated dimensions and that canvas drawing is upright on both phone browsers.
- Start on the main thread for simplicity. Move inference to a Web Worker only if the progress screen freezes.

### 7b. Clean-up (`src/pose/`)
- **Gaps:** interpolate gaps of 3 frames or fewer per landmark when visibility is low. Longer gaps are marked, and any measurement using them is later flagged "low confidence" rather than guessed.
- **Smoothing:** zero-phase smoothing (centred, e.g. Savitzky–Golay, window 5–7 frames at 30 fps) on pixel coordinates. Offline analysis lets us look ahead, so there's no lag. Keep the **raw** track too: Kinovea measures single raw frames, so module 14 compares raw vs smoothed against the reviewer and picks the strength. The strength is set in config.

### 7c. View facts (`src/movement/`)
- **Measured side** (side view): the side with higher mean visibility for shoulder, hip, knee, ankle, heel and foot_index, with lower z as a tie-breaker. Recorded in the result.
- **Facing direction** (side view): the sign of `foot_index.x − heel.x` at baseline.
- **View confirmation:** reuses the shoulder-width ratio, as a safety net if the side and front clips were swapped.

### 7d. Movement detection (`src/movement/`, pure functions)
- **Signal:** hip-midpoint height, normalised by the baseline leg length (hip to ankle), so thresholds work for any body size and distance. Knee angle is the secondary signal.
- **Standing baseline:** the first window of 0.5 s or longer where the knee angle is near its maximum and hip vertical speed is below a small threshold. Baseline values are **medians over that window** (more stable than one frame): stance width, shoulder width, heel height (floor level), ankle shin–foot angle, shoulder–wrist angle, hip-midpoint x.
- **Phases:**
  - `descentStart`: the hip drops more than 5% of leg length below baseline
  - `bottom`: the frame with the lowest hip (largest y) between descent and ascent
  - `ascentEnd`: the hip returns within 5% of baseline
  - Phases: `standing-start → descent → bottom → ascent → standing-end`
- **Rep count:** the number of descent→ascent cycles, using hysteresis (two thresholds) so small bobs don't count. It is written to handle N reps in case the client chooses 3 reps; the default expectation is 1.
- **Output:**
  ```ts
  interface PoseTrack   { view: 'side'|'front'; videoW: number; videoH: number; fpsActual: number;
                          frames: Frame[] }                  // raw + smoothed landmarks, mediaTimeMs
  interface Movement    { baseline: { startIdx: number; endIdx: number; values: BaselineValues };
                          reps: Rep[]; bottomIdx: number;     // of the analysed rep
                          side?: 'left'|'right'; facing?: 'left'|'right';
                          flags: QualityFlag[] }              // low-confidence frames, gaps, etc.
  ```
  Modules 8 and 9 then become small pure functions: `(PoseTrack, Movement, spec) → Reading { value, frameIdx, mediaTimeMs, landmarksUsed, confidence }`.

### 7e. Testing and tuning tools
- **Unit tests** (Vitest) with synthetic landmark sequences of a known shape: one squat, two squats, a bob, a late start, a missing baseline. This builds on the old demo's `?selftest` idea.
- **Fixtures** from the week-1 test clips: save their landmark tracks as JSON in `tests/fixtures/`, so phase detection can be tuned and regression-tested without a phone.
- **Debug page** (`dev/debug.html`, not linked from the app): load any video file, run the pipeline, draw landmarks on each frame, and plot hip height and knee angle over time with the baseline, descent, bottom and ascent marked. It's the fastest way to see why a clip fails, and it's useful in modules 8–14 too.

**Done when:** for every week-1 test clip, the baseline, bottom and phases fall where a person watching the video would put them (checked on the debug page), the unit tests pass, and analysis of one view finishes in under about 45 s on the mid-range test phone.

---

## 8. Directory structure

One Vite + TypeScript project. Folders for later modules are created now, but stay empty until those modules start.

```
POC_Sqauts_Analysis/
├─ index.html                      app entry
├─ package.json  tsconfig.json  vite.config.ts  vitest.config.ts
├─ .npmrc                          cache=D:\npm-cache
├─ .gitignore  README.md  CLAUDE.md  PLAN.md
├─ .github/workflows/deploy.yml    S3 + CloudFront (copied when the build works)
│
├─ public/
│  ├─ mediapipe/wasm/              MediaPipe runtime (self-hosted)
│  ├─ models/                      pose_landmarker_lite.task, pose_landmarker_full.task
│  └─ guide/                       setup illustrations (phone placement, side/front stance)
│
├─ src/
│  ├─ main.tsx
│  ├─ app/                         [4] App shell, flow.ts (assessment state machine), screen router
│  ├─ config/                      [1,2,3,5,6,7] every tunable number and text
│  │   ├─ reference-bands.json        bands, pass/fail rules, interpretation templates
│  │   ├─ measurement-spec.ts         landmarks + frame rule per measurement (from the spec doc)
│  │   ├─ camera.ts                   stream constraints, bitrate, container preference
│  │   ├─ framing.ts                  live check limits (visibility, margins, size, level)
│  │   ├─ quality.ts                  post-recording check limits
│  │   └─ movement.ts                 baseline/phase thresholds, smoothing window, model choice
│  ├─ types/                       pose.ts, movement.ts, attempt.ts, assessment.ts
│  ├─ geometry/                    [7→8,9] pure 2D maths: angle of 3 points, line vs vertical/horizontal, distances, px conversion
│  ├─ capture/                     [3,5,6] browser-facing capture code
│  │   ├─ camera.ts                   open stream, read actual settings, lens fallback, wake lock
│  │   ├─ sensors.ts                  level (orientation) + stillness (motion), iOS permission
│  │   ├─ live-pose.ts                lite model loop on the preview
│  │   ├─ framing-checks.ts           check rules → pass/fail + single instruction (pure)
│  │   ├─ recorder.ts                 MediaRecorder, container choice, WebM duration fix
│  │   ├─ auto-stop.ts                stop after the rep and the return to standing (pure)
│  │   ├─ quality-check.ts            post-recording checks on the live track (pure)
│  │   └─ voice.ts                    spoken prompts and countdown
│  ├─ pose/                        [7] MediaPipe-specific
│  │   ├─ landmarker.ts               load models (GPU → CPU fallback), lite/full instances
│  │   ├─ landmark-ids.ts             named indices (LEFT_HIP = 23 …)
│  │   ├─ frame-stepper.ts            seek + requestVideoFrameCallback → exact frames
│  │   ├─ analyze-video.ts            full pass → PoseTrack (with progress callback)
│  │   ├─ gaps.ts                     short-gap interpolation, low-confidence marking
│  │   └─ smoothing.ts                zero-phase smoothing
│  ├─ movement/                    [7] pure functions over PoseTrack
│  │   ├─ side-and-facing.ts          measured side, facing direction, view confirmation
│  │   ├─ baseline.ts                 standing window + baseline values
│  │   ├─ phases.ts                   descent / bottom / ascent, rep count
│  │   └─ analyze-movement.ts         PoseTrack → Movement
│  ├─ storage/                     [6] db.ts (IndexedDB), attempts.ts, assessments.ts
│  ├─ ui/                          [4]
│  │   ├─ screens/                    Home, SetupGuide, Permissions, Framing, Recording,
│  │   │                              Review, Analysing, Results (placeholder)
│  │   ├─ components/                 InstructionBanner, CheckList, LevelBubble, Countdown,
│  │   │                              QualityBadges, AttemptsStrip, VideoPreview, ProgressBar
│  │   └─ styles/
│  ├─ measurements/                [8,9]  later: side/ (7 files), front/ (3 files)
│  ├─ results/                     [10]   later: annotate, evaluate, combine
│  └─ report/                      [11,12] later: report view, PDF, CSV, downloads
│
├─ dev/                            debug.html + debug.ts (video in → overlay + phase plots)
├─ tests/
│  ├─ unit/                        geometry, framing-checks, quality-check, auto-stop, baseline, phases
│  └─ fixtures/                    synthetic tracks + landmark JSON from real test clips
├─ validation/kinovea/             [2,13] protocol notes, template.csv (compare script later)
└─ docs/                           scope, measurement-spec, landmark-mapping, camera-setup,
                                   ux-flow (wireframes), kinovea-protocol, decisions
```

Why this split:
- `capture/` and `pose/` touch browser APIs. `geometry/`, `movement/` and the `*-checks` files are **pure**, so most logic is tested on a laptop in milliseconds.
- `pose/` (how we get landmarks) is separate from `movement/` (what the landmarks mean). If MediaPipe is ever swapped or upgraded, only `pose/` changes.
- `geometry/` is top-level because modules 5, 6, 7, 8 and 9 all use it.
- `config/` keeps every number the client or module 14 might tune in one place.

---

## 9. Order of work and timeline (modules 1–7 ≈ 6 working days)

| Day | Main work | Runs alongside |
|---|---|---|
| 1 | M1 spec, shared definitions, open questions to the client · scaffold + HTTPS on phone | M2 landmark mapping starts |
| 2 | M2 bands config, Kinovea protocol · M3 setup doc + camera stream | M4 wireframes |
| 3 | M4 screens with stub data · **bare recorder → first test clips** | M3 checked on 2 phones |
| 4 | M5 live framing checks + level/stillness | Test clips go to the Kinovea reviewer |
| 5 | M6 auto-stop, quality check, attempts, retry, resume | M7 frame stepper started on the laptop with test clips |
| 6 | M7 clean-up, baseline, phases, debug page, unit tests | M6 polish on phones |

Critical path: **test clips by Day 3** (they unblock M7 and Kinovea), and **client answers by Day 3** (landmark definitions, reps per view).

---

## 10. Risks and how we handle them

| Risk | Impact | Mitigation |
|---|---|---|
| iPhone Safari differences (MP4 only, motion permission needs a tap, fps limits) | Recording or level check fails on iPhone | Test on an iPhone from Day 3. Ask for permissions on a button tap. Container chosen by feature detection |
| Variable frame rate recordings | Frame numbers don't match Kinovea | Use real `mediaTime`. Report the timestamp first. Export the frame image for the reviewer (Module 12) |
| WebM without duration (Chrome) | Seeking breaks in the app and in Kinovea | Prefer MP4. Patch the WebM duration header |
| Wrong lens picked (ultra-wide) | Distorted angles | Zoom = 1, a lens picker fallback, and the setup guide says "1× lens" |
| Phone not level | Torso lean, arm drift and depth biased | A blocking level check. Record the roll in metadata |
| Analysis too slow / phone heats up | Long wait on the Analysing screen | Full model only on the rep window, a progress bar, and a Web Worker if needed |
| Hip landmark ≠ reviewer's click point | Systematic error on trunk–thigh and depth | Agree definitions in M2. Otherwise measure the offset in M14 and report it |
| Client changes to 3 reps per view | Phase logic and quality check change | Rep detection already handles N reps; only the quality rule changes in config |

## 11. Decisions still needed

From the client: the open questions in Module 1.

From you:
1. **Git:** make `POC_Sqauts_Analysis` the new repo on the existing GitHub remote (`jatinhexa/Squat-POC`, replacing the demo) or on a new remote? Note that the folder name is spelled "Sqauts"; rename it now if that wasn't intended, before any tooling depends on the path.
2. **UI framework:** this plan recommends **Preact**. Plain TypeScript also works but gets messy across about 8 screens and the report cards.
3. **Test phones:** which Android and which iPhone we test on from Day 3.

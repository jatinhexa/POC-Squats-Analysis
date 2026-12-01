# POC Scope and Acceptance Criteria

HexaCoder Technologies · Overhead Squat POC · Module 1

## In scope
- Phone-first **web app** opened from an HTTPS link (Chrome on Android, Safari on iPhone). Nothing to install.
- One movement: **bodyweight overhead squat**.
- In-app capture with the phone's back camera on a stand: **side view first, then front view**, one rep per view, starting and ending standing.
- Phone placement guidance and a **full-body / setup check before recording**.
- **Retry** after each recording and **choice of the attempt to keep**.
- Frame-by-frame 2D pose analysis of both kept videos (MediaPipe Pose Landmarker, on the phone).
- The **10 measurements** from the brief (7 side, 3 front), each with reading, annotated frame, timestamp and one-line interpretation.
- One **combined report** (summary page + detail card per measurement) with placeholder score, recommendations and exercises.
- **Download** of both original videos, the report (PDF) and the readings (CSV).
- Support for the client's **Kinovea validation**: same frames, timestamps, frame images, CSV.

## Out of scope (POC)
- Customer onboarding (goals, health conditions, age, gender) and test selection.
- Accounts, login, server-side storage, multi-device history. Everything stays on the phone.
- Movements other than the overhead squat.
- A real scoring model and real exercise prescription (placeholders only).
- Native iOS/Android apps.

## Acceptance criteria
| # | Criterion | Checked by |
|---|---|---|
| A1 | A trainer completes side + front capture with a new participant **without our help**, following only the in-app guide | Client run-through |
| A2 | Recording is blocked until the full body (with raised arms), view, phone level and stillness checks pass | Deliberate failure tests |
| A3 | After each recording the app shows quality results within ~1 s and allows retry and choosing any earlier attempt | Test on 2 phones |
| A4 | Kept videos are saved unchanged and can be downloaded, and they open and seek in Kinovea | Kinovea |
| A5 | Each kept video is analysed frame by frame; the baseline, bottom and phases match what a person sees | Debug page on test clips |
| A6 | The report shows all 10 measurements with reading, annotated frame, timestamp + frame number and interpretation | Report review |
| A7 | App readings are compared with the reviewer's Kinovea readings and an error table is produced per measurement | Validation (Module 13) |
| A8 | Analysis of one view takes under ~45 s on the mid-range test phone | Timing log |

## Open questions sent to the client (Day 1)
| # | Question | Default until answered |
|---|---|---|
| Q1 | Reps per view: the brief says 1, the sample report says 3 | **1** (detection already supports N) |
| Q2 | Which 3 key findings go on the summary page | Knee flexion, trunk–thigh flexion, ankle dorsiflexion (the 3 with bands) |
| Q3 | Points the Kinovea reviewer clicks (hip joint centre vs greater trochanter; toe tip vs 5th metatarsal head) | MediaPipe definitions, offsets reported |
| Q4 | Acceptable error per measurement | Proposed: ±5° for angles, ±5 % for offsets |
| Q5 | Hosting: HexaCoder AWS or the client's | HexaCoder AWS (S3 + CloudFront) |
| Q6 | Test phone models | One mid-range Android + one iPhone |
| Q7 | Side view standard: always show the participant's right side? | Recommended **right side**; the app handles either |

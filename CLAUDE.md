# CLAUDE.md

Overhead squat assessment POC for **HexaCoder Technologies**: a phone-first web app that records a side
and a front view of one overhead squat and measures it from MediaPipe pose landmarks.

Read first: [PLAN.md](PLAN.md) (modules 1–7 plan and status), [DEVELOPMENT.md](DEVELOPMENT.md)
(setup, commands, structure, conventions), [docs/measurement-spec.md](docs/measurement-spec.md)
(exact definition of every measurement). Client brief: `C:\Users\VICTUS\Downloads\Overhead Squat POC Brief.pdf`.

## Rules for this project
- Install everything on the **D: drive only**, never C:. The npm cache is set to `D:\npm-cache` in `.npmrc`.
- Measurements are **2D image-pixel coordinates** (MediaPipe normalised x × video width, y × video height),
  matching manual Kinovea measurement. Never use 3D world landmarks or normalised coordinates for angles.
- Keep each frame's **real media timestamp** (`requestVideoFrameCallback` `mediaTime`); report timestamp + frame number.
- Kept videos are stored and downloaded **unchanged** (no re-encode, no trimming).
- No Python and no backend in the core POC. TypeScript + Preact + Vite static app (AWS S3 + CloudFront later).
- Every tunable number and all interpretation text lives in `src/config/` (not in code).
- Pure logic (`geometry/`, `movement/`, `capture/*-checks`, `quality-check`, `auto-stop`, `app/flow.ts`) has no
  browser APIs and is unit-tested with synthetic tracks in `tests/`. Keep it that way.
- Keep `docs/measurement-spec.md` and `src/config/measurement-spec.ts` in sync.
- Use "HexaCoder Technologies" in client-facing text.
- No GitHub repo for now. Commit or push only when asked.
- Run `npm test` and `npm run typecheck` before saying work is done.

## Status
Modules 1–12 implemented (see PLAN.md status table): capture, analysis, the 10 measurements, annotated frames,
report screen, PDF / CSV / Kinovea pack downloads. Next: Module 13 (compare the reviewer's Kinovea CSV with the
app CSV), Module 14 (accuracy tuning with real clips), Module 15 (AWS S3 + CloudFront deployment, handover docs).

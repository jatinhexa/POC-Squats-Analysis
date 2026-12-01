# Decision Log

HexaCoder Technologies · Overhead Squat POC

| # | Date | Decision | Why |
|---|---|---|---|
| D1 | Nov 2026 | Measure in **2D image pixels**, like Kinovea; never 3D world coordinates for reported readings | The client validates against manual Kinovea measurements on the same frames |
| D2 | Nov 2026 | MediaPipe Pose Landmarker in the browser; **lite** model live (framing, quick checks), **full** model on every frame of the kept videos | Live needs speed; reported readings need accuracy |
| D3 | Nov 2026 | **No backend, no Python.** Static TypeScript app on AWS S3 + CloudFront | Simplest hosting; videos never leave the phone |
| D4 | Nov 2026 | Two-part report: summary page like the sample + detail cards for all 10 measurements | The brief requires annotated frame + timestamp + interpretation for every measurement |
| D5 | Nov 2026 | Retry after recording, with automatic quality checks | Problems during the rep only show after recording |
| D6 | 30 Nov 2026 | **Phone never moves between views**: the participant turns 90° on the same floor mark | Same framing and level for both views, faster setup |
| D7 | 30 Nov 2026 | **Real media timestamps** (`requestVideoFrameCallback` `mediaTime`) for every analysed frame | Phone videos often have variable frame rate; counted frames drift |
| D8 | 30 Nov 2026 | **Bottom frame = lowest hip midpoint** | One shared, robust definition for all "at the bottom" measurements |
| D9 | 30 Nov 2026 | Baseline = per-landmark **medians** over the standing window | More stable than a single frame |
| D10 | 30 Nov 2026 | **Preact** for the UI (with Vite + TypeScript) | Small (3 kB), component-based screens without React's weight |
| D11 | 30 Nov 2026 | Prefer **MP4 (H.264)** recording; WebM fallback with a duration fix | MP4 plays and seeks reliably in Kinovea; Chrome WebM lacks duration |
| D12 | 30 Nov 2026 | Attempts stored in **IndexedDB** on the phone | Survive reloads and phone calls; no server |
| D13 | 30 Nov 2026 | Every tunable number and text in `src/config/` | Module 14 tunes without code changes |
| D14 | 30 Nov 2026 | Self-host MediaPipe wasm and models (fallback to Google's hosted model URL) | No third-party CDN dependency at the gym |
| D15 | 30 Nov 2026 | Phone level measured from the **gravity vector** (`devicemotion`), not `deviceorientation` angles | Orientation angles are unstable when the phone stands upright; gravity gives image roll directly |
| D16 | 30 Nov 2026 | Measurements are **pure functions** `(track, movement) → Reading`, and each reading carries its overlay as data | Unit-testable with synthetic tracks; the same overlay draws the report image, PDF and Kinovea frame |
| D17 | 30 Nov 2026 | Side view: a joint counts as visible if **either** side is | The far side is hidden behind the body in a side-on view |
| D18 | 30 Nov 2026 | Report built once after analysis and **stored** with the assessment (readings + JPEG frames) | Report opens instantly; PDF, CSV and the Kinovea pack use exactly the same frames |
| D19 | 30 Nov 2026 | Key findings default to the 3 banded measurements; placeholder score = share of banded/pass-fail items within band or passed | Brief defines bands for these 3; both are config values (client question Q2) |
| D20 | 30 Nov 2026 | PDF with jsPDF (vector text, embedded JPEG frames); Kinovea pack zip with fflate (stored, not recompressed) | Small libraries, run fully on the phone, no server |

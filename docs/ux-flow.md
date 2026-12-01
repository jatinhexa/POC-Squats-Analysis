# Assessment Flow (UI/UX)

HexaCoder Technologies · Overhead Squat POC · Module 4

State machine: [`src/app/flow.ts`](../src/app/flow.ts). Screens only render state and send events.

```
Home ──START──▶ Setup guide ──▶ Permissions (camera + motion, one tap)
                                   │
                                   ▼
             ┌──────────── Capture (SIDE) ◀────────── RETRY ───┐
             │  live checks → Ready (1.5 s) → REC → 3-2-1       │
             │  recording → auto-stop → quality check → save    │
             ▼                                                   │
          Review (SIDE): preview · quality · attempts strip ─────┘
             │ KEEP
             ▼
          Turn: "turn 90° to face the camera, don't move the phone"
             ▼
          Capture (FRONT) ⇄ Review (FRONT)
             │ KEEP
             ▼
          Analysing (full model, both views, progress)
             ▼
          Results (movement detection now; report in Modules 10–12)
```

## Screen notes
| Screen | Key points |
|---|---|
| Home | Participant **code** only (no names or health data). Lists assessments on this phone: Resume / Results / Delete |
| Setup guide | Top-view placement diagram + 5-item checklist (from `docs/camera-setup.md`) |
| Permissions | One tap asks for the camera and (iPhone) motion access, and loads the pose model |
| Capture | Full-screen preview (not cropped, so frame edges are real), skeleton overlay, dashed safe-area box, **one instruction at a time**, level bubble, ready bar, checks drawer, lens picker, big REC button. Voice prompts and countdown beeps. Auto-stop, manual Stop, 20 s limit |
| Review | Video player, quality badges with plain reasons and times, attempts strip (pick any attempt), Retry / Keep, download original. Keeping a failed attempt needs confirmation |
| Turn | Tells the participant to turn on the same mark; phone stays put |
| Analysing | Frees the camera, runs the full model with progress, retry on error |
| Results | Per view: baseline, rep, bottom (time + frame), key frames with skeleton, hip-height chart; downloads; JSON export |

## Resilience
- Flow state is saved to `localStorage`, attempts and analysis to IndexedDB: a reload or a phone call doesn't lose recordings.
- After a reload, camera screens restart at Permissions (the camera must be reopened on a tap).
- Screen wake lock keeps the screen on; a portrait-only hint appears in landscape.

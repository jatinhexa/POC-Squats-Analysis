# Kinovea Measurement Protocol (for the client's reviewer)

HexaCoder Technologies · Overhead Squat POC · Module 2

Goal: measure **the same frames** the app measured, by hand, so the readings can be compared.

## What you receive from the app (per assessment)
- Both **original videos** (side and front), exactly as recorded.
- For every measurement: the **timestamp** (mm:ss.mmm), the **frame number** and the **frame image** the app used.
- A **CSV** of the app's readings.

## Setup in Kinovea
1. Open the original video (MP4 preferred).
2. Go to the timestamp the app reports (*Time* display set to milliseconds). Compare with the app's frame image to confirm it is the same frame; step ±1 frame if needed.
3. Do **not** calibrate or correct perspective. The app measures in raw image pixels, like Kinovea's default.

## How to measure each reading
Use the near side of the body in the side view. Use the agreed landmark points (see `landmark-mapping.md`).

| # | Measurement | Frame | Kinovea tool | Points / line |
|---|---|---|---|---|
| 1 | Peak knee flexion | App's peak frame | Angle | Hip – knee – ankle. Reading = 180° − angle |
| 2 | Peak trunk–thigh flexion | App's peak frame | Angle | Shoulder – hip – knee. Reading = 180° − angle |
| 3 | Ankle dorsiflexion excursion | Standing baseline frame **and** app's peak frame | Angle (two-segment) | Shin (knee→ankle) vs foot (heel→toe). Reading = standing angle − peak angle |
| 4 | Torso lean | Bottom frame | Line + angle to vertical | Hip → shoulder against vertical |
| 5 | Squat depth | Bottom frame | Line + angle to horizontal | Hip → knee against horizontal; note above/below |
| 6 | Forward arm drift | Baseline frame and app's peak frame | Line + angle to vertical | Shoulder → wrist; reading = peak − standing |
| 7 | Visible heel lift | Step through the rep | Visual / marker | Note the first frame the heel visibly leaves the floor, or "no lift" |
| 8 | Pelvis shift | Baseline and app's peak frame | Marker + distance | Hip midpoint x change ÷ stance width (foot centre to foot centre) |
| 9 | Knee tracking | Bottom frame | Marker + distance | Each knee x vs its own foot centre x ÷ stance width; inward/outward |
| 10 | Wrist height | Bottom frame | Marker + distance | Wrist height difference ÷ shoulder width; which is higher |

## Recording your results
Fill in `validation/kinovea/template.csv`, one row per measurement per clip:

`clip, view, measurement, timestamp_ms, frame, reviewer_value, unit, notes`

- `measurement` uses the app's ids: kneeFlexion, trunkThighFlexion, ankleDorsiflexion, torsoLean, squatDepth, armDrift, heelLift, pelvisShift, kneeTracking, wristHeight.
- Angles in degrees, offsets in %. For direction readings, use signed values: squat depth negative = above horizontal; pelvis shift positive = participant's right; knee tracking positive = inward; wrist height positive = left higher.

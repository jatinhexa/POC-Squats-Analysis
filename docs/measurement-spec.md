# Measurement Specification

HexaCoder Technologies · Overhead Squat POC · Module 1 (v1)

The single source of truth for how each measurement is computed. The machine-readable copy is
[`src/config/measurement-spec.ts`](../src/config/measurement-spec.ts); keep the two in sync.

## Conventions
- **Coordinates:** 2D image pixels, origin top-left, **x right, y down**. MediaPipe's normalised
  output is converted with `x × videoWidth`, `y × videoHeight` before any maths. Angles on normalised
  coordinates are wrong because a portrait frame is not square.
- **Vertical / horizontal:** the image's vertical and horizontal axes. The phone level check
  (roll within ±2°) makes them equal to true vertical and horizontal. This is also what Kinovea uses.
- **Units and rounding:** degrees and %, reported as whole numbers (as in the brief's examples).
  Internally full precision is kept.
- **Left / right:** always the **participant's** left / right. MediaPipe's `LEFT_*` landmarks are the
  participant's left side when the image is not mirrored (back camera).

## Shared definitions
| Term | Definition |
|---|---|
| Leg length | 90th percentile over the clip of the distance hip midpoint → ankle midpoint (the standing length) |
| Hip drop `d(t)` | (hip-midpoint y − baseline hip-midpoint y) ÷ leg length. 0 = standing, positive = lower |
| Standing frame | `d < 0.05` and hip vertical speed < 0.25 leg lengths/s |
| **Standing baseline** | First run of standing frames lasting ≥ 0.5 s before the first descent. Baseline values are **per-landmark medians** over the last ≤ 1.5 s of that run. If the clip has no still start but several reps, the standing pause (≥ 0.2 s) between two reps is used instead, the following rep is measured, and the movement is flagged `baseline-between-reps` (the in-app quality check still asks for a still start) |
| Rep | Hysteresis on `d`: armed when `d ≥ 0.15`; starts at the last frame before that with `d ≤ 0.05`; ends at the first frame after the bottom with `d ≤ 0.05` |
| **Bottom frame** | Frame with the largest `d` (lowest hip) inside the rep. Used by every "at the bottom" measurement |
| Peak frame | Frame where a "peak" measurement reaches its extreme. Recorded per measurement; may differ from the bottom frame by a few frames |
| Measured side (side view) | The side nearest the camera: higher mean visibility of shoulder, hip, knee, ankle, heel and foot index; ties broken by lower MediaPipe z |
| Facing direction (side view) | Sign of `foot_index.x − heel.x` at baseline: positive = facing image right. Defines "forward" |
| Foot centre (front view) | Mean x (and y) of ankle, heel and foot index of that foot |
| Starting stance width | Distance between the two foot centres at baseline |
| Starting shoulder width | Distance between the two shoulders at baseline |

## The 10 measurements
Landmarks: S = shoulder, E = elbow, W = wrist, H = hip, K = knee, A = ankle, Hl = heel, T = foot index (toe).
Side-view measurements use the **measured side** only.

| # | View | Measurement | Formula (2D pixels) | Frame | Reported as | Reference |
|---|---|---|---|---|---|---|
| 1 | Side | Peak knee flexion | `180° − ∠(H, K, A)` | Frame of maximum flexion in the rep | Degrees | Band 134–150° |
| 2 | Side | Peak trunk–thigh flexion | `180° − ∠(S, H, K)` | Frame of the smallest S–H–K angle | Degrees | Band 129–146° |
| 3 | Side | Ankle dorsiflexion excursion | `θ(t) = ∠ between shin (A→K) and foot (Hl→T)`; result = `θ(baseline) − min θ(t)` | Frame of the smallest θ | Degrees | Band 39–46° |
| 4 | Side | Torso lean | Angle of H→S against vertical, positive = forward | Bottom frame | Degrees forward | Reading only |
| 5 | Side | Squat depth | Angle of H→K against horizontal; **below** when hip y > knee y | Bottom frame | Degrees above/below horizontal | Pass if below horizontal |
| 6 | Side | Forward arm drift | `α(t)` = angle of S→W against vertical (up), positive = forward; result = `max(α(t) − α(baseline))` | Frame of the largest forward change | Degrees | Reading only |
| 7 | Side | Visible heel lift | Heel rise `r(t) = (heel y baseline − heel y(t))` ÷ foot length (Hl→T at baseline); lift when `r ≥ 0.06` for ≥ 100 ms | First frame of the sustained lift | Frame + time, or "No lift visible" | Pass if no lift |
| 8 | Front | Pelvis shift | Hip-midpoint x − baseline x, converted to the participant's left/right; result = largest absolute change ÷ starting stance width | Frame of the largest change | Direction + % | Reading only |
| 9 | Front | Knee tracking | For each side: knee x − foot-centre x, sign so that **toward the midline = inward**; ÷ starting stance width | Bottom frame | L and R, % in/out | Reading only |
| 10 | Front | Wrist height | Wrist y difference (left vs right) ÷ starting shoulder width | Bottom frame | Which wrist is higher + % | Reading only |

### Notes per measurement
- **1, 2:** the angle at the middle point is the interior angle (0–180°) computed with `atan2` of the two vectors.
- **3:** the shin-to-foot angle is measured between the shin vector pointing **up** (ankle→knee) and the foot vector pointing forward (heel→toe). Standing value is ~90°; it closes as the knee travels forward over the toes. Excursion = standing − smallest.
- **4, 6:** "forward" uses the facing direction. A participant facing image-right leaning forward moves the shoulder to the right of the hip. Torso lean can be negative (backward). Arm drift is reported as 0 / "No forward drift" when the arms never moved forward of the standing line.
- **5:** reported as `X° below horizontal` or `X° above horizontal`. Pass when below. Value is signed: positive = below.
- **7:** the 6 % of foot length threshold (~1.5 cm for a 25 cm foot) and 100 ms duration are starting values in config, tuned in Module 14. Value 1 = lift visible, 0 = no lift; the maximum rise (% of foot length) is in the CSV details. With no lift, the bottom frame is shown.
- **8:** direction is taken from the landmarks themselves: "left" = toward the participant's LEFT_HIP side of the image (robust even if a video were mirrored). With the back camera the participant's left is on the image's right. With no shift (< 0.5 %) the bottom frame is shown.
- **9:** inward for the left knee = knee x moved toward the right foot relative to the left foot centre (and vice versa). Value = the larger inward offset; both sides are reported. Negative = outward.
- **10:** the higher wrist has the smaller y. Value signed: positive = left wrist higher.

## Frame images (Module 10)
Every reading has an **annotated frame** (crop around the body, reference-sheet style: red = angle lines and arcs,
teal = offsets, white dashed = reference lines such as vertical, horizontal, standing position or floor line) and the
**raw full frame** at the same timestamp, for the Kinovea reviewer. Overlays are pure data (`Reading.overlay`)
produced by the measurement functions and drawn by `src/results/annotate.ts`.

## Confidence
A measurement is flagged **low confidence** (shown, not hidden) when any landmark it uses on its
frame was interpolated or has visibility < 0.5, or when the rep/baseline was not found cleanly.

## Expected accuracy (to confirm with the client)
High: 1, 4, 5, 10, 2 (\*hip definition). Medium: 6, 8. Lower: 9, 3, 7 (lowest). See
[landmark-mapping.md](landmark-mapping.md) for the reasons.

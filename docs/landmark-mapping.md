# Landmark Mapping: MediaPipe ↔ Anatomy ↔ Kinovea

HexaCoder Technologies · Overhead Squat POC · Module 2

The app and the Kinovea reviewer must click the **same anatomical points**, or every comparison
carries a systematic offset. Agree this table with the reviewer before validation starts (client question Q3).

| MediaPipe landmark (index L/R) | What MediaPipe estimates | Suggested Kinovea click point | Known issue / effect |
|---|---|---|---|
| Shoulder (11 / 12) | Shoulder joint centre (approx.) | Acromion, or the visual centre of the shoulder | Small vertical offset. Minor effect on torso lean and trunk–thigh |
| Elbow (13 / 14) | Elbow joint centre | Lateral epicondyle | Not used by a reading |
| Wrist (15 / 16) | Wrist centre | Ulnar styloid / wrist centre | Fine for arm line and wrist height |
| Hip (23 / 24) | **Hip joint centre** (inside the pelvis) | Often the **greater trochanter** (bony point on the side) | The trochanter sits a few cm higher and more lateral. Effect: a **systematic offset of a few degrees** on trunk–thigh flexion, squat depth and torso lean. Agree the definition, or measure the offset in Module 14 and report it |
| Knee (25 / 26) | Knee joint centre | Lateral femoral epicondyle / joint line | Usually close |
| Ankle (27 / 28) | Ankle joint centre | Lateral malleolus | Usually close |
| Heel (29 / 30) | Back of the heel | Calcaneus (back of the heel) | **Jittery**, the main reason heel lift is low accuracy |
| Foot index (31 / 32) | **Toe tip** | Toe tip, or 5th metatarsal head | **Must agree**: it changes the foot axis and therefore ankle dorsiflexion |

## Why some measurements are less reliable from 2D phone video
| Measurement | Accuracy | Physical reason | Mitigation |
|---|---|---|---|
| Visible heel lift | **Lowest** | At 3 m with 1080×1920 portrait video the person is ~**5 px per cm**. A 1 cm lift ≈ 5 px, close to MediaPipe's heel jitter | Lift must exceed 6 % of foot length for ≥ 100 ms; 60 fps if possible; heels visible and well lit; barefoot or flat shoes |
| Ankle dorsiflexion excursion | Medium–low | The foot axis comes from two close, jittery points (heel, toe); shoes hide the foot shape | Smoothing; agree the toe point; fitted shoes or barefoot |
| Knee tracking | Medium–low | Small sideways offsets; loose clothing hides the knee; knees also move toward the camera, which a 2D front view can't separate | Fitted shorts; report as % of stance width, flag low visibility |
| Pelvis shift | Medium | Small sideways movement relative to stance width | Stable phone, centred participant |
| Forward arm drift | Medium | Wrist and shoulder overlap the head/torso at the bottom in side view | Contrasting top, arms visible |
| Trunk–thigh flexion | High\* | \*Hip definition offset (above) | Agree hip point |
| Knee flexion, torso lean, squat depth, wrist height | High | Large segments, clear joints | Level phone (roll within ±2°) |

## Perspective and lens notes
- Keep the lens at about **hip height** and the participant **centred**: distortion grows toward the frame edges.
- Use the **1× main lens**, not the ultra-wide (strong barrel distortion bends straight body segments).
- In the side view the far leg is hidden behind the near leg; all side measurements use the **near side**.
- A tilted phone rotates the image's vertical: torso lean, arm drift and depth all shift by the roll angle. Hence the blocking level check.

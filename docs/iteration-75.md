# 75 · Does the model react to a change in scenery?

[Open the camera and trajectory viewer](../evidence/TaniWorld-crossing75.html) · [See the Q4 keyboard test](iteration-74.md) · [Review the measurements](../evidence/review75.json)

![The largest change in FP32 prediction at the crossing](../evidence/crossing75.jpg)

**Yes, on this turn.** The Q4 was still at the crossing at 02:19 and then turned right under keyboard control. Native REFe C1 selected a different plan in 11 of the 41 matched observations when shown the new scene. The largest displacement between corresponding waypoints was 3.70 m. There was no change in the power, coast or brake category. Small differences in the amount of steering and acceleration still matter if the output is fed back to the simulator.

This is a shadow study. The driver controlled the car. The HUD said “Continue straight” because manual driving had no planned destination. The recorded command remained straight. No model output had any effect on a future frame. The 10 Hz interval refers to simulation timestamps. Both model paths ran offline. This study leaves the simulator at **0.74.0** and changes no driving defaults.

## Inspect the crossing

Open the standalone viewer in a browser. It contains every original camera JPEG from the two runs and works offline. Drag the divider to compare the views. The teal bars show each observation's maximum waypoint separation. Select a bar or drag the timeline to inspect a different time. The orange bar marks the selected time. The gray points show the remaining keyboard trajectory at 0.2 s intervals, truncated at the end of the recording.

At tick 8406, 1.10 s after restarting, the Q4 was already pointing toward a shop window. The 0.73 frame produced plan 40 with a four-second endpoint 25.47 m forward and 11.25 m right. The 0.74 frame produced plan 12 with an endpoint 22.56 m forward and 8.96 m right. The normalized throttle request fell from 0.375 to 0.286 while the normalized steering request rose from 0.174 to 0.178. At this tick, substituting only the right camera also changed the TensorRT plan from 40 to 12.

| Change at a fixed pose | Same plan ID | Same pedal category | Median gap | 95th percentile | Largest gap |
|---|---:|---:|---:|---:|---:|
| 0.73 to 0.74, FP32 | 30/41 | 41/41 | 0.615 m | 2.143 m | 3.702 m |
| 0.74 FP32 to mixed TensorRT | 41/41 | 41/41 | 0.011 m | 0.046 m | 0.0695 m |
| 0.74 straight to right, FP32 | 15/41 | 40/41 | 1.778 m | 5.069 m | 5.477 m |
| Change only front, mixed | 38/41 | 41/41 | 0.275 m | 0.563 m | 1.697 m |
| Change only left, mixed | 38/41 | 41/41 | 0.160 m | 1.246 m | 2.315 m |
| Change only right, mixed | 29/41 | 41/41 | 0.315 m | 3.198 m | 5.381 m |
| Change only rear, mixed | 37/41 | 41/41 | 0.099 m | 2.138 m | 2.324 m |

A gap is the largest Euclidean XY distance among 20 corresponding waypoints on a single pair of predicted trajectories. Percentiles use nearest ranks. The four single-camera tests use three old views and one updated image from the same time and pose. They intentionally mix appearances to isolate sensitivity. Effects can interact. In particular, replacing only the right camera produced more changes than replacing all four. This does not justify removing, skipping or reusing any camera.

## What the alternate command means

For a separate FP32 comparison I changed the navigation command to right at each observation on the new build while holding the images and motion fixed. This is a hypothetical intervention, even for frames after the corner. It tests conditioning. It does not show successful route following.

For a partial external check, I moved the measured Q4 body centre 1.324 m back to its rear axle, transformed the future axle position into the current local forward and left axes, and compared the predicted position at the same horizon. At one second, 31 frames had enough future history. Mean distance to the manual track was 1.644 m on 0.73, 1.666 m on 0.74 and 1.449 m under the alternate right command. At two seconds, 21 frames were eligible. Mean distances were 5.754, 5.906 and 5.230 m respectively. The keyboard sequence uses sustained full power. It measures one reconstructed maneuver. It cannot establish an optimal target or safety performance. A smaller distance can reflect a similar speed choice alone.

## Runtime and fidelity

| RTX 4060, 0.74 | Median | p95 | Under 100 ms |
|---|---:|---:|---:|
| Four calibrated RGB images with synchronous JPEG encoding | 70.60 ms | 85.90 ms | 39/41 |
| Native PyTorch FP32 | 1,138.77 ms | 1,146.81 ms | 0/41 |
| TensorRT mixed vision and FP32 planner with CUDA graph | 173.82 ms | 179.98 ms | 0/41 |

The baseline capture median was 69.40 ms. Rendering and inference were measured in different runs on the PC. These rows exclude bridge transport and cannot establish end-to-end control rate. Inference times include decode through control readout after warmup. The GPU and model were synchronized before and after each prediction. TensorRT used the existing verified engine.

**The 100 ms and exact parity criteria both remain open.** No new-scene TensorRT result had an identical full output digest or identical continuous controls to its native counterpart, despite matching the selected index on all 41 samples. The largest absolute steering difference was 0.000946. Five of five repeated current-build inputs matched their own first digest separately for each backend. The [broader camera scheduling test](iteration-73.md) also found a plan change with the full graph. The present sample is one short turn with strongly correlated observations.

## Inputs and checks

The [capture tool](../tools/crossing75.mjs) sent actual key events, advanced 60 simulation ticks per second and verified all 176 recorded states against [the installed keyboard run](../evidence/key74-installed.json). It used seed 42, normal traffic and the feedback kinematics contract. The simulator sent all four 960 × 512 calibrated Brown–Conrady views for ticks 8340–8580 in steps of six. The script requested JPEG quality 0.96. A later [encoder audit](iteration-76.md) showed that the serial path used 0.92 for every camera. Both original archive manifests retain the requested value. The reproduction script now requests and reports 0.92. Inputs contain the same calibration, ego dynamics, navigation command and clock. The previous rendering substitutes the [archived modules](../tools/display-73.json). The measured rendering change includes the entire storefront revision, including geometry, signs and glass. It cannot attribute a decision to a single material.

The [native and graph runner](../tools/crossing75.py) checked the archive and camera hashes, calibration, steering input, checkpoint and finite outputs. It alternated old and new inference order. The [intervention runner](../tools/probe75.py) repeated ten graph outputs across both builds, then tested the camera replacements. The [JavaScript checker](../tools/review75.mjs) recalculated the distances and reviewed the data independently of the Python comparison code. The [Chrome test](../tools/view75.mjs) exercised all seven comparisons, all four feeds, the divider, seeking and playback. It checked the narrow layout and verified that the viewer made no external requests.

[Original cameras](../evidence/crossing75-old.zip) · [Updated cameras](../evidence/crossing75-new.zip) · [Native and TensorRT outputs](../evidence/crossing75-results.json) · [Intervention outputs](../evidence/probe75.json)

Run in a working copy with the same PC inference environment, verified model and engine, Playwright and local Chrome. The HTML and summary can be regenerated directly from the published evidence using the last two commands. No private model, engine, keys or Spark environment are in this evidence package.

```powershell
node tools/crossing75.mjs --disk --ref
node tools/crossing75.mjs --disk
python -B tools/crossing75.py
python -B tools/probe75.py
node tools/review75.mjs
node tools/view75.mjs
```

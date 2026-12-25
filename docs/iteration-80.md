# 80 · Steering from unmarked roads in the front camera

[Watch dry runs](../evidence/TaniWorld-stone80.mp4) · [Watch snow runs](../evidence/TaniWorld-snow80.mp4) · [Inspect all eight recordings](../evidence/TaniWorld-stone80.html) · [View the test results](../evidence/summary80.json) · [Recover the Q4 from the boulevard curb](iteration-79.md)

## What changed

The earlier [Stone Lane comparison](iteration-78.md) used the future route to rank predicted paths and constrain steering. This study tests a different question. Can the Q4 follow the lane using just the camera images, vehicle motion and discrete navigation commands? All eight runs use the same local mixed FP16 and FP32 C1 engine. The steering experiments keep the model's winning trajectory and every brake request. All use [acceleration preview](../tools/horizon77.py), which can increase throttle when the winning path consistently accelerates over the 2.4 s and 3.2 s windows. Preview alone is already a change from the original C1 tracker.

These trials run through the [experimental controller](../tools/candidates77.py) and the [browser harness](../tools/run77.mjs). They do not change manual driving, the regular bridge or the model weights. On the live 0.79 installation, keyboard recovery at the Central Boulevard crossing is still available. See the [video](../evidence/TaniWorld-pin79.mp4) for the narrow steering range where Z is useful.

### Keyboard check on the running server

The [arrow key regression](../tools/arrows80.mjs) opened the running [local simulator](http://127.0.0.1:4173/) in a separate Chrome profile with a fixed simulation clock. The original key log from the screenshot was unavailable. The test reconstructed the stop on the crossing at [02:19](../evidence/arrows80-8340.jpg). Using Up and Right, the Q4 moved [33.08 m in the next four seconds](../evidence/arrows80-8580.jpg) with no contact. Holding full throttle for this test took the Q4 over the simulated speed limit.

Two tighter turns touched the curb. Both recovered 2.12 m backwards in the first second of throttle, with a single contact each. The rear tyre case showed the [alignment prompt](../evidence/arrows80-8478.jpg) before the [reverse prompt](../evidence/arrows80-8512.jpg). Across all three tests, [527 samples](../evidence/arrows80.json) matched the WASD records in position, heading, wheel angle, speed, gear, throttle, distance, contacts and traffic clamps. All 309 simulator tests passed on staging and the installed build. The five camera regression tests passed on both as well.

## Measured drives

Every row uses a fresh Chrome session, the calibrated four-camera rig, Q4 dynamics and the Navigator trip from point 5 to point 6. The test stops at contact or at 30 simulated seconds. A pass requires at least 100 m, no contact, no emergency traffic clamp, route adherence and the whole vehicle inside the implied right lane. Minimum clearance is the smaller signed distance from the vehicle corners to the centre or shoulder over all 60 Hz simulation steps. Negative values indicate a boundary crossing.

| Recording | Distance | Smallest clearance | Corrections / plans | Median request | Result |
|---|---:|---:|---:|---:|---|
| [Dry, preview only](../evidence/stone80-preview.json) | 32.94 m | −0.499 m | 0 / 82 | 180.2 ms | Contact |
| [Dry, arc fit](../evidence/stone80-curve.json) | 94.62 m | −1.719 m | 0 / 149 | 180.1 ms | Contact |
| [Dry, camera](../evidence/stone80-edge.json) | 176.91 m | +0.404 m | 243 / 301 | 180.1 ms | Pass |
| [Dry, camera, seed 841](../evidence/stone80-edge841.json) | 177.34 m | +0.404 m | 247 / 301 | 181.7 ms | Pass |
| [Rain, camera](../evidence/stone80-rain.json) | 85.83 m | +0.416 m | 248 / 301 | 180.5 ms | Under 100 m |
| [Snow, shoulder detector](../evidence/stone80-snow.json) | 35.06 m | −0.504 m | 3 / 82 | 179.4 ms | Contact |
| [Snow, paired tracks](../evidence/stone80-ruts.json) | 166.41 m | +0.181 m | 257 / 301 | 180.1 ms | Pass |
| [Snow, refined tracks](../evidence/stone80-snowfit.json) | 165.15 m | +0.216 m | 263 / 301 | 182.6 ms | Pass |

“Corrections” counts decisions with a camera-induced steering change above 10⁻⁷. The [arc fit](../tools/curve80.py) separately changed all 149 steering requests using the winning trajectory alone. Its first lane breach came at 9.35 s. Preview alone breached at 5.95 s. Both variants hit a vehicle. The dry camera run needed corrections on 81% of decisions. These passes show assisted driving on this stretch only. They do not establish that unaided C1 can drive it or that the trip was completed.

The dry runs began with identical four-image hashes, ego signals, navigation command and model outputs, as did the three snow runs within their own group. All use seed 42 except the labelled repeat. Seed 841 leaves the first observation unchanged. Outputs diverge from decision index 1. This repeat is weak evidence of generalization to new traffic or roads.

## How to read the comparison

The two films show the actual front JPEGs at simulation speed. After contact the left panel holds the final available image, captured just before impact. Measurements and subtitles sit outside the camera image. The [viewer](../evidence/TaniWorld-stone80.html) works offline. Select a drive and choose **Largest error** or **Inspect edge ×3**. The green trace is the camera estimate, even when the controller rejected it. The amber line interpolates the reference edge at 4.5, 7.5 and 10.5 m, computed afterwards from recorded poses. To replay all four cameras at the original rate, load all numbered ZIP parts for a single recording using Replay.

### Steering geometry

The [edge estimator](../tools/edge80.py) samples a flat ground plane in 25 cross sections from 4.5 to 10.5 m. Projection uses the same front optical transform, focal lengths, principal point and Brown–Conrady coefficients as the recorded image. The bridge reuses the already decoded CAM_F0 buffer. The detector votes for a light step bordering a smooth, darker surface. It searches 121 offsets and 41 slopes and fits a weighted straight line across the section. Confidence requires at least 17 supported slices, a mean vote of 0.40, a bounded slope and plausible right edge distance. A failed gate returns the original steering request.

The first two dry drives allowed offsets above 0.80 m. A later offline check of the failed arc-fit drive found a false match at tick 882. The detector estimated 0.84 m when the shoulder was 4.19 m away. Requiring over 1 m rejects this reading and changes no dry assisted decision. The archives retain the original gate versions. Snow produced three different false matches even with the tighter gate.

The [snow estimator](../tools/ruts80.py) instead searches for two darker tracks separated by 1.50 m with brighter snow inside and outside them. It assumes the right edge is 1.50 m from the pair's midpoint. This estimate uses a nominal width tuned after the failed snow drive, so its errors include changes in road width. A high-contrast synthetic test exposed a plateau of equal votes. The refined variant estimates the centre and slope across that band with squared vote weights.

The steering controller aims 1.68 m inside the estimated edge, 7.5 m ahead of the car centre. In rear-axle coordinates, with forward distance x and rightward offset y, target curvature is 2y / (x² + y²). The tracker retains a ±0.014 band in normalized steering around the corresponding bicycle-model command and limits changes relative to the measured wheel angle. Neither estimator uses future coordinates or actor labels. These methods assume a locally planar road, right-hand traffic and visible edge or track cues. The operator chooses the estimator in advance. A high vote can correspond to the wrong feature.

## Review and limitations

The [replay check](../tools/review77.mjs) validates the JPEG digests, all 64 proposals and six component logits at each decision, winning scores with DDC, discrete navigation, controller commands, vehicle state, contacts, and lane margins. An independent JavaScript implementation compares each command against the Python controller. It reuses the simulator's physics. The [offline projection](../tools/truth80.mjs) and [image check](../tools/edge-check80.py) compare each measurement with the recorded road. Every one of the 1,587 online camera outputs, including missing estimates, matched the CPU replay from the archived front JPEGs. The [summary check](../tools/summary80.mjs) also verified that all 647 original brake requests were preserved over the 1,818 decisions and 7,272 images.

| Gate | Finding | Decision |
|---|---|---|
| Lane keeping | Dry and paired-track snow runs met the 100 m test. Rain fell short. | Keep modes experimental. |
| Edge estimation | Accepted dry and rain estimates were within 5.3 cm of the reference. All three accepted shoulder estimates in snow missed by over 2 m. | The bright shoulder detector is unsuitable for snow. |
| Snow refinement | Minimum clearance rose from 18.1 to 21.6 cm. Errors over 25 cm fell from 16 to 1. Travel fell 1.26 m. | Prefer the centred fit for further snow trials. Validate on new widths and less regular tracks. |
| Latency | No request below 100 ms. Median inference alone ranged from 169.29 to 172.15 ms. The 30 s trials took 67.00 to 74.73 s of wall time. | The real-time requirement remains open. |
| Parity | Local RTX 4060, TensorRT 10.16.1.11 with mixed FP16 and FP32. No native FP32 comparison in this study. No DGX activity. | No claim of zero loss. |

The percentile error at 95% of accepted readings fell from 25.2 to 22.3 cm in the two snow-track trials. Dry seed 42 was 3.5 cm and rain 4.7 cm. Offline detector times exclude decode and ran under varying CPU load. Refined snow took 2.05 ms median and up to 125.62 ms while other tests ran. Request times in the table come from the live browser trials, which were run one at a time. The snow appearance comes from the weather preset. The study does not validate real tyre grip, depth or snow deformation. Even a high-confidence camera fit can be misplaced. The visibly regular tyre paths, repeated facades and soft vegetation in these recordings still limit realism.

## Reproduction

Run from the project directory with Node, a local Chrome install, Playwright Core and the existing Python environment. For new GPU drives use an unused recording name, the configured local TensorRT engine and a free bridge port 8787. The test bridge runs only on loopback. The ordinary simulator can continue using port 4173.

```powershell
$env:TANI_PYTHON = "$HOME/venvs/tanitad/Scripts/python.exe"
node tools/run77.mjs --disk --name=local-dry --experiment=edge
node tools/run77.mjs --disk --name=local-snow --experiment=tracks2 --weather=snow
```

Other experiment values are `preview`, `curve` and `tracks`. Pass `--seed=841` or `--weather=rain` for the other conditions. A new dry run uses the tighter gate. Check the delivered archives without regenerating them using `node tools/summary80.mjs --check`. The [camera regression tests](../tools/test_edge80.py) use NumPy and Node, with no GPU.

To regenerate the analysis in a working copy, these commands recreate local MJPEG files and overwrite derived reports, timings, films and the viewer. Keep the delivery copy for digest comparisons.

```powershell
$runs = 'preview','curve','edge','edge841','rain','snow','ruts','snowfit' | ForEach-Object { "stone80-$_" }
node tools/review77.mjs @runs
node tools/truth80.mjs @runs
& "$HOME/venvs/tanitad/Scripts/python.exe" -B tools/edge-check80.py @runs
node tools/encode80.mjs
node tools/summary80.mjs
node tools/index80.mjs
node tools/view80.mjs
```

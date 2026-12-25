# 76 · Restarting the Q4 and preparing the cameras

[Watch both keyboard tests](../evidence/TaniWorld-keys76.mp4) · [Open the measurements](../evidence/review76.json) · [Inspect the camera and model study](iteration-75.md)

## Central Boulevard at 02:19

Save any active recording and reload [TaniWorld](http://127.0.0.1:4173/). Press **W** or **Up** to drive. **D** or **Right** steers right. If a tire reaches the curb, release power, check behind and tap **X** at rest. Follow the steering cue if shown. Press **W** briefly to back up, brake with **S** and tap **X** at rest to return to Drive.

![Q4 stopped at the reconstructed crossing](../evidence/key76-installed-standing72-8340.jpg)

The original screenshot contains no key trace. The test drives to a similar position from the normal start in default traffic, stops with 53.33 m on the trip meter and holds until 02:19. The [old collision check](iteration-72.md) treated the mirror-width body as solid down to the ground. It stopped the car with the nearest tire still 428 mm from the curb. The current short-street check uses tire geometry and [preserves the wheel angle during initial reverse](iteration-73.md) if centering would wedge a front tire.

* With the tires clear, the Q4 travelled **33.08 m** in four seconds. The turn had zero contacts or emergency traffic clamps.
* With an earlier steering input, the Q4 touched the curb once, backed away **2.12 m**, stopped and returned to Drive. The simulator kept the tire collision enabled.
* The [browser run](../evidence/key76-installed.json) matched all 355 prior states. The [video](../evidence/TaniWorld-keys76.mp4) plays 30 simulated frames per second at 20 fps so the taps are easier to see. Measurements and key cues sit outside the browser image. These full-throttle checks exercise manual control and can exceed the speed limit. REFe did not drive.

## Choosing the camera path

**One at a time** remains the default. In Simulation settings, choose **REFe camera reads → Batch four** to queue four fresh views before reading back JPEGs. This is available for Manual + shadow, External live and synchronized runs using standard JPEGs. Choosing parallel workers in synchronized mode uses their separate queue. Planner precision, calibration and timing policy remain separate.

Every 960 × 512 view gets a dedicated canvas in a [bounded pool](../src/rig-jpeg.js). Four uncompressed RGBA surfaces represent 7.5 MiB of pixels before browser and driver overhead. Allocation happens before the first exposure. Unsupported sizes or allocation failure fall back to individual reads. The pool releases its slots when leaving external modes or disabling batching. Each draw copies the current framebuffer immediately. Deferring the synchronous JPEG operation lets the GPU work on the following views. No previous tick supplies missing images.

### Preparing for weather changes

In **Manual**, stop the vehicle and open **Simulation settings → Prepare C1 weather** before recording. This optional step renders rain, snow, wet night and the selected weather at the current location. It discards those images. The installed browser test clicked Cancel once and then ran all four passes. It checked the complete serialized simulation state, controller dispatch count and recording state. The settings panel checked for a local bridge on port 8787. It was offline. The preparation step sent no observations.

On the test PC, preparation took **4.29 seconds** including the progress display. The first snow capture in the driving test fell from **1,837.1 ms to 33.0 ms**. The first path to render a new material can pay for GPU program compilation. The paired test deliberately switches from rain to snow at the second pose. Batching went first on that pose. These results include first-use stalls and do not establish an inherent cost for either encoder. A different scene, GPU, quality setting or driver can need additional setup.

| Four calibrated cameras, RTX 4060 | Pairs | Median individual | Median batch | p95 individual | p95 batch | Faster batches |
|---|---:|---:|---:|---:|---:|---:|
| [Crossing, cold weather effects](../evidence/sensors76-installed.zip) | 82 | 40.1 ms | 34.7 ms | 61.8 ms | 61.8 ms | 80 |
| [Same sequence after preparation](../evidence/sensors76-warm-installed.zip) | 82 | 39.7 ms | 34.6 ms | 53.0 ms | 44.6 ms | 81 |
| [Orchard comparison](../evidence/batch-76.json) | 60 | 40.5 ms | 32.3 ms | 61.7 ms | 58.5 ms | 55 |

Each crossing comparison has 41 daylight poses and 41 matching poses with rain, snow or wet night. The order alternates. The [reviewer](../tools/review76.mjs) uses nearest-rank percentiles. The capture tool's console summary uses the upper middle sample for even-length arrays. The table uses the reviewer's values throughout. Timings include scene update, four renders and synchronous JPEG strings. They exclude inference, network transfer, recording and display. In the warmed run the largest batch was 70.2 ms. The longest individual four-view sequence was 222.5 ms. The Orchard worker path measured 26.4 ms median and 47.2 ms p95 with all 240 JPEGs matching individual reads. An [earlier drive](iteration-42.md) shows why camera timing alone cannot predict a route's completion time.

### What varied

* The installed cold run matched 327 of 328 paired images. The front daytime view at tick 8352 differed from the archive by [21 out of 491,520 pixels](../evidence/diff76.json). Each changed channel moved by one 8-bit level in an 8 × 8 region.
* A [separate run](../evidence/retest76.json) at the same tick had a different mismatch, in the right camera during wet night. [Repetition](../evidence/repeat76.json) at 41 poses showed no changes within a fixed weather and pose across 176 four-camera captures, including 16 passes at the suspect pose. The two methods each went first. The evidence cannot isolate the cause.
* After preparation, all 328 paired JPEGs matched, including all 164 daytime images against the [previous study](../evidence/crossing75-new.zip). This is a sample. Exact reproduction across arbitrary launches remains unproven.

![Right camera during the repeated rainy night test](../evidence/repeat76-71ec0fef444dbf6d35708fcbdd73d5a5a600ac16725cfe50e903874d2a2984b9.jpg)

### JPEG correction and recording integrity

The previous study requested quality 0.96, but the serial encoder always used 0.92. The archived manifests retain the requested value. [Replaying the old code](../evidence/sensors76-original.zip) produced identical bytes for both requests on all 164 images. The new implementation honors explicit quality. At 20 probe views the tables for 0.96 and 0.92 differed in the actual JPEG files. Standard REFe input remains 0.92. Native worker-only manual recordings retain 0.91. The old study's reproduction script now requests the effective 0.92 explicitly.

The [transport test](../evidence/readout76-installed.json) used a test double for the controller. It checked all 100 recorded JPEGs against the sent data, including exposure metadata and navigation, then reopened five clips with nine state samples each. The configurations were shadow, live and synchronized batched reads, synchronized individual reads and synchronized parallel workers. Injecting a failure on the third camera after one complete packet stopped recording without sending an incomplete packet. Shadow returned to manual driving. Synchronized control paused. **M**, **P**, then **W** restored manual movement. This checks camera failure handling separately from the geometry bug at the crossing.

## REFe C1 on the PC

The [offline runner](../tools/infer76.py) used the same checkpoint, tracker, engine and four camera inputs as study 75. It warmed up twice per backend and timed synchronized processing of each packet. The car followed keyboard input throughout. These are 41 correlated observations at 100 ms of simulation time apart. No REFe output controlled the vehicle. The DGX Spark was not used for this test.

| Path | Median, ms | p95, ms | Matching previous outputs on the same backend |
|---|---:|---:|---:|
| [Native FP32, cold capture](../evidence/infer76.json) | 1139.32 | 1152.27 | 40/41 |
| Mixed TensorRT graph, cold capture | 172.45 | 180.24 | 40/41 |
| [Native FP32, prepared capture](../evidence/infer76-prepared.json) | 1136.47 | 1148.94 | 41/41 |
| Mixed TensorRT graph, prepared capture | 172.75 | 176.83 | 41/41 |

Both backends selected plan 16 on the changed frame at 8352. Comparing the old and new captures within each backend, the largest waypoint shift was 0.181 mm in FP32 and 4.255 mm with the graph. The maximum absolute normalized control difference was 0.00000381 in FP32 and 0.00010436 with the graph. Rerunning the archived packet matched its earlier tensor digest, score, selected path and commands on each backend.

**The 100 ms and exact FP32 goals remain open.** Comparing native FP32 with the mixed graph on the cold sample, selected plan IDs agreed on 41/41 frames. Raw tensor digests agreed on 0/41. The maximum waypoint difference was 6.95 cm. Matching one backend against its previous run checks reproducibility only. It cannot establish equivalence between precisions, traffic safety, or closed-loop driving ability.

## Reproduction and review

The installed regression suite passed 301 tests. The [independent checker](../tools/review76.mjs) verifies archive and model identities, JPEG quantization tables, camera exceptions, keyboard states, video digests, controls and measurements. Its [report](../evidence/review76.json) retains failed criteria. The JS checks are separate from the Python inference and [pixel difference measurement](../tools/diff76.py). The manifest from a prior cold trial is retained as retest76.json. Keep it as a historical observation. Fresh captures can differ.

In a working copy with local Chrome, Playwright, FFmpeg and the configured PC inference environment, use the commands below. The capture scripts replace the corresponding evidence in the working copy. Run in a separate copy to preserve the published measurements. The project includes no private keys, checkpoint or compiled engine.

```powershell
node --import ./tools/test-imports.mjs --test tests/*.test.mjs
node tools/key76.mjs --disk --installed
node tools/encode76.mjs --installed
node tools/readout76.mjs --disk --installed
node tools/batch-sensors.mjs --disk --76
node tools/sensors76.mjs --disk --ref
node tools/sensors76.mjs --disk --repeat
node tools/sensors76.mjs --disk --installed
node tools/sensors76.mjs --disk --installed --warm
python -B tools/diff76.py
python -B tools/infer76.py
python -B tools/infer76.py --prepared
node tools/review76.mjs
```

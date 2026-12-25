# 09 · Finding the cause of an Orchard Circle failure

**The original C1 planner and simulator tracker did not negotiate the junction.** The car drifted across the centerline and the simulator rejected two moves into the raised splitter. The recorded front view, scores, other commands and control history help separate model and controller behavior.

## Inspect the evidence

1. Open Replay and choose Import recording. Select the [C1 ZIP](../evidence/REFe-circle.zip) and its [matching comparison file](../evidence/REFe-circle.commands.json) together. No model or GPU inference is needed to inspect this pair.
2. At 8.00 s the reference tracker commands maximum allowed left steering. At 9.80 s the first straight-command prediction intersects the splitter. At 12.70 s the three predicted endpoints show their largest spread. At 14.20 s the selected straight-command plan has a high score with a predicted impact 0.20 s ahead.
3. Select a command to hide its line. Markers are one second apart. The dotted white trace is the rear axle's actual recorded future through the next four seconds or the end of the clip. The other traces are predictions conditioned on the same recorded inputs. The vehicle never drove all three futures.
4. For a new C1 recording, start the native bridge and open Analysis, Compare REFe commands, then Run this frame. Only an explicit request transmits the four JPEGs, motion and calibration to the loopback server. A held frame uses its own capture tick and corresponding motion. Results stay in the current player until exit. For persistent results use the offline command below.

[Watch the four stored cameras](../evidence/REFe-circle.mp4) or [watch the command comparison](../evidence/REFe-commands.mp4). The raw input contains no pathway or label overlays. Video timing follows the simulation clock.

## What happened

We ran the smaller standalone P5C C1 from the private Hugging Face checkpoint, four native 960 × 512 images at each 100 ms of simulation time. FP32 was preserved throughout, with TF32 disabled. The controller applies each output for six ticks. The model receives current camera images, calibration, motion and a high-level command. The controller uses the selected path without privileged world or lane data.

| Reference trial on the installed RTX 4060 | Measurement |
| --- | --- |
| [Browser and model run](../evidence/refe-circle.json) | 17 simulated seconds in 230.378 wall seconds through save, 0.07379× real time |
| End-to-end response | 1,228.8 ms median, 1,246.4 ms p95 |
| Inputs and controls | 684 archived images at 171 timestamps, 170 responses applied, final exposure at the stop boundary |
| Motion | 47.17 m from rest, 6.16 m/s peak |
| Centerline | First measured crossing at tick 663, maximum intrusion 0.245 m at tick 777 |
| First splitter onset | Tick 856 at 14.267 s, speed 3.031 m/s before the step |
| Second splitter onset | Tick 880 at 14.667 s, speed 0.127 m/s before the step |
| Other participants | Minimum sampled clearance 0.648 m to vehicle 9. No measured contact with a moving participant |
| Plan versus actual future rear axle | 0.315 m mean distance at 1 s over 161 pairs, 5.103 m at 4 s over 131 pairs |

The [60 Hz reconstruction](../evidence/refe-circle-audit.json) applied every recorded control from the same initial world state. It reproduced all 341 saved ego states. The [CSV](../evidence/refe-circle.csv) contains the original sample times. The source archive used version 0.8. Both onsets occurred between state samples, so its original counter advanced without recording the instantaneous cause. Version 0.9 retains each onset's exact tick, speed before the tick, rejected pose, cause and participant ID when applicable. It distinguishes different participants on successive ticks. Repeated contact with the same object and label is debounced for 18 ticks. Standalone continuation parts can include an onset just before their first sampled state.

An earlier centerline diagnostic excluded the entire junction, including parts of the straight approaches. The revised calculation uses the physical axes of all four straight arms up to the splitter. Inside the circulating lane a centerline margin is undefined. Distances are approximate horizontal footprints including mirrors. Collision response is a rejected step and a speed reset. These contact observations do not imply an impact force or a damage estimate.

## What can be inferred from the paths

The baseline [pure pursuit controller](https://publications.ri.cmu.edu/storage/publications/pub_files/pub3/coulter_r_craig_1992_1/coulter_r_craig_1992_1.pdf) derives a curvature from a point 1.2 s ahead. With forward x and left y in metres it requests a clockwise wheel angle of −atan2(5.6y, max(3, x² + y²)). Divide by 0.57 and clip to ±0.78 for the normalized steering input. At tick 480 all three high-level commands chose proposal 35. The straight target was 0.068 m forward and 0.272 m left. All three commands saturated left. The forward distance was too small for a stable direction estimate.

To test a plan geometrically we transformed every predicted rear axle position to the world frame, applied its predicted yaw, then advanced 1.4 m along that heading to recover the body center. We tested the oriented footprint against the rendered splitter hulls at 5 Hz. The check is retrospective. It does not modify the command, run the chosen path in closed loop or test the continuous swept volume.

| Same images and ego state at ticks 588–852 | Left | Straight | Right |
| --- | ---: | ---: | ---: |
| Plans with a sampled splitter intersection, out of 45 | 40 | 41 | 45 |
| With assumed width reduced from 2.21 to 1.8 m | 36 | 30 | 40 |

The interval begins with the first observed straight-path intersection and ends at the final plan before contact. It was chosen after observing this failure. At tick 852 the straight plan scored 0.923 yet intersected the splitter at its first 0.2 s sample. The score therefore cannot be treated as a calibrated probability of safety. [All 171 comparisons](../evidence/circle-predictions.json) include the endpoints, controls and intersection times. The displayed warning tests this junction's splitters only.

## Lossless reuse within an observation

The DINOv3 encoder sees the four images before navigation enters either decoder. We run the full unchanged encoder once, hold its native FP32 output in a temporary module and reuse it only for the same contiguous input tensor in that request. Each of the three commands still executes the original forward path from the backbone output onward. This avoids persistent caches, frame skipping, cross-frame approximations and changes to live inference.

For 26 evenly spaced observations we alternated which method ran first, synchronizing CUDA for each measurement. Each independent call decoded all four JPEGs again. The comparator hashed the bytes of all 64 × 20 × 3 trajectory outputs and the raw score tensors, then checked the complete selected plan, index, predicted score and steering, throttle and brake.

| Measurement | Result |
| --- | ---: |
| Independent full calls per three commands, median / p95 | 3,528.56 / 3,544.32 ms |
| Shared encoder per three commands, median / p95 | 1,204.98 / 1,215.96 ms |
| Median speed ratio | 2.928× |
| Identical raw tensor pairs and identical decoded outputs | 78 of 78 |
| Matches with logged straight plans and controls, excluding timings | 170 of 170 |
| Peak allocated GPU tensor memory during offline test | 1,645.75 MiB |

The result file is bound to the exact ZIP by SHA-256. It contains timing, proposal hashes and per-command predictions. The checksum detects a mismatched archive. It does not authenticate who generated a comparison file. Use trusted runs.

This optimization accelerates analysis of repeated inputs. It cannot accelerate a new live camera frame by the same factor. A rough cost estimate for the 24 encoder blocks alone is 24 × 4 × (24ND² + 4N²D) floating-point operations for N = 1,925 tokens per camera and D = 1,024 channels, about 6.1 trillion operations. At the [RTX 4060 nominal 15 shader TFLOPS](https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4060-4060ti/), that arithmetic alone would take around 0.41 s at peak. This estimate assumes conventional dense FP32 kernels. It omits LoRA, nonlinearities, memory transfers and decoders. [PyTorch's numerical accuracy guidance](https://docs.pytorch.org/docs/stable/notes/numerical_accuracy.html) explains why algebraic equivalence or an unchanged dtype alone cannot guarantee bitwise equality. No quantization or reduced precision was enabled for this trial. The tested matches cannot establish universal zero performance loss.

The project’s yaw-table implementation documents a hard-coded zero steering slot in the historical data loader. We retained that convention, and yaw rate times ten in slot four as specified in the checkpoint. We have not independently inspected the whole training bank. The pinhole rig's actual calibration is passed per observation. Its optics and orientation differ from the calibration embedded in the research model.


## Experimental tracking trial

To isolate steering sensitivity when the forward target is short, an optional [tracker](../tools/conditioned.py) scales the existing normalized steer by clamp(x / 2 m, 0, 1)². The planner, camera rig, weights, proposal selection, scores, throttle and brake law remain unchanged. The model still sees the ensuing change in ego motion and images. The 2 m threshold is a design experiment. Neither the simulation bridge default nor the stored baseline predictions were replaced.

The [first 19 s](../evidence/REFe-circle-support.zip) delivered 190 predictions and 764 stored images, 50.88 m of travel, zero reported contacts and a 0.565 m minimum centerline margin on the evaluated straight. The multiplier differed from one on 63 predictions. Wall time through save was 254.75 s. [First segment video](../evidence/REFe-circle-support.mp4) and [control audit](../evidence/refe-circle-support-audit.json).

We started a second browser, rebuilt the first 1,140 ticks by applying the 190 logged controls, then requested 175 new predictions over 17.5 simulated seconds. The [boundary check](../evidence/control-boundary.json) matched the poses, navigation, weather, signals and actors. Front, left and right JPEGs matched byte for byte. The rear JPEG differed at 389 of 491,520 pixels around the top of a following vehicle and a distant streetscape, with mean absolute channel error 0.00168 of 255 and maximum 38. The continuation is a separate trial. It does not demonstrate bitwise deterministic image regeneration. All input cameras were freshly rendered.

The [resumed recording](../evidence/REFe-circle-support-next.zip) shows a new failure. At tick 1,419 (23.65 s cumulative) the ego car tried to enter while vehicle 4005 was crossing from the left. The ego car had been moving at 5.037 m/s and the active command had zero brake. At tick 1,438 it attempted to move forward again at 0.058 m/s. Both were recorded as vehicle contacts. After that, the blocking response held the two cars in place. The run ended at 64.99 m of cumulative travel. This change did not solve the junction. [Second segment video](../evidence/REFe-circle-support-next.mp4), [measurements](../evidence/refe-circle-support-next.csv) and [60 Hz reconstruction](../evidence/refe-circle-support-next-audit.json).

The recorded acceleration of −302 m/s² at the first contact is a discrete speed reset divided by the simulation time step. It is not a physical crash pulse. The revised player excludes contact onsets from strong-braking events while preserving the original acceleration in the CSV.

## Verification

The [interactive comparison check](../evidence/REFe-commands.json) loaded all 171 comparisons, rejected a different ZIP and exercised the projected overlays, raw-camera change, toggles, previous/next frame and panel transitions at 1,280, 1,440 and 1,700 pixels wide. At state tick 777, re-evaluating the held tick 774 through the live reference bridge reproduced all three stored plans, controls and raw-output digests. The movie contains 341 browser states at 20 Hz. Raw JPEG films include the exposure at both endpoints. See the [verification commands](../README.md) to repeat these tests. The exact archived numbers apply to this build.

![REFe command overlay](../evidence/REFe-commands-768.jpg)


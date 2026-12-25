# Comparing REFe engines on one camera frame

**The new TensorRT option evaluates three navigation commands with one full-resolution vision pass.** The median for a three-command comparison was 203.47 ms on the RTX 4060. In this experiment a separate TensorRT call for each command took 516.26 ms in total. This change only accelerates Replay comparisons. The live planner already processes one command per observation.

[See the browser](../evidence/command-engines-40.jpg) · [Measured results](../evidence/triple-bench-40.json) · [Inspect all six plans](../evidence/command-engines-40.json) · [Driving modes and directions](iteration-37.md)

## Reproduce the difference in Replay

1. Close any old REFe bridge window, then open **Start REFe.cmd**. Open **Start TaniWorld.cmd** or refresh the running browser.
2. Open [this calibrated four-camera clip](../evidence/REFe-circle-calibrated-curb-next.zip) in **Replay**. Select **Analysis → Compare REFe commands**. Seek to 13.000 seconds in this clip, simulation tick 1800.
3. Choose **Native FP32** and **Run this frame**. Repeat with **TensorRT FP16**. Switch between them to see the paths projected onto the front image. Selection here does not change the live driving engine. Each session keeps its two sets of results separate.
4. The comparison lists matching proposal IDs, exact control triples and the largest XY difference at any corresponding waypoint across the three commands. The recorded command was **straight**. On the right-turn alternative the selected proposal changed from 59 to 13. Maximum displacement was 695.5 mm. The left and straight paths changed by up to 11.7 and 21.9 mm. These are differences between two model results, not measured errors against a ground-truth driving path.

At the same tick in [a different recording](../evidence/REFe-circle-calibrated-next.zip), all three proposal IDs matched, with up to 25.1 mm path difference. The [browser regression](../tools/triple-ui.mjs) opens this clip with its [archived native answers](../evidence/REFe-circle-calibrated-next.commands.json), switches recordings, runs each backend, navigates to another frame and returns. Results follow the active recording, image and engine.

## Cost and numerical checks

| Four cameras at 960 × 512 | Median | 95th percentile | Mean |
| --- | ---: | ---: | ---: |
| Three separate mixed calls | 516.26 ms | 534.50 ms | 517.98 ms |
| Shared mixed vision | 203.47 ms | 209.44 ms | 202.92 ms |

All 40 image sets completed faster with sharing. The ratio of medians was 2.54×. The [benchmark](../tools/triple-bench.py) warms both paths, alternates test order and compares raw output digests, selected trajectories, scores, proposal IDs and controls. Times cover JPEG decoding through controller output and hashing. They exclude ZIP reads, browser display and HTTP. Peak PyTorch allocation was 1,508 MiB. TensorRT, driver and browser allocations are outside this figure.

For all 120 command cases the results matched independent mixed-precision inference exactly on these inputs. The recorded native baseline agreed on 119 proposal IDs and zero exact control triples. Mixed results cannot be treated as native. [Native offline comparison of three newer observations](../evidence/explicit-native-40.commands.json) also matched the original logged commands at all three ticks, including six independent native branch checks.

The [comparison code](../tools/commands.py) processes the current image tensor once. It uses one local set of image features and camera positions for three separate FP32 planner evaluations. Every new request decodes four images. It does not reuse features from an earlier driving frame. Per-branch timings account for different work. Only the aggregate duration measures a full comparison. The [local bridge](../tools/bridge.py) serializes requests and requires an explicit mixed endpoint. The [Replay panel](../src/commands.js) checks the selected engine, timestamp, command order and trajectory-based controls before caching a response. Existing FP32 imports still use the archive digest and recorded-plan checks. The new comparison option requires the installed TensorRT engine.

The independent score remains 80/100 or 72.5 without earlier endurance credit. Full live 10 Hz inference and zero loss relative to FP32 remain unverified.

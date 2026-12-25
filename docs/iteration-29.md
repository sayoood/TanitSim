# Selecting and measuring REFe engines

**Start REFe.cmd** runs the loopback bridge. In the simulator, open **Settings → REFe engine** for shadow, live and synchronized testing. To record a trip, press **N**, set A and B, choose **REFe · synchronized**, then choose the engine, pacing and recording allowance. **C1 · Calibrated** is available in Cameras before starting the trip. The explicit choice is locked for the run and its recording. The preference is held for the current page. Open **Replay**, select the files together and press **I** to see the engine.

| Setting | Computation on this PC | Recommended use |
| --- | --- | --- |
| Bridge default | The original endpoint. The supplied Start REFe launcher defaults to FP32. | Existing policies and compatibility |
| Native FP32 | Original C1 model at full resolution with TF32 disabled | Reference measurements |
| TensorRT FP16 | Mixed precision image network, native FP32 planner, scorer and controller | Testing the faster path |
| FP16 + CUDA graph | Same packed engine with static GPU buffers and recorded launches | Repeated fixed-rig tests |

[Settings](../evidence/runtime-settings.jpg) · [Trip setup](../evidence/REFe-nav-2-11-trt-graph-fast-26-options.jpg) · [Replay](../evidence/runtime-replay.jpg)

## How the bridge works

The HTTP request names the chosen engine. Multiple tabs cannot globally switch each other’s policy. The bridge checks the origin and uses a serial loopback server. A missing explicit backend is rejected with HTTP 409. Invalid outputs clear the current control. A synchronized Navigator trip ends offline on a failed reply. Live control brakes when a reply is absent or stale. Starting a new mode cancels pending requests and discards late results. The compatible default still accepts other policies. A custom bridge may lack the status endpoint.

The Windows runtime checks the RTX 4060, Python 3.13, PyTorch 2.11.0+cu128, TensorRT 10.16.1.11, engine SHA-256, input layout and binding types. The plan is bound to this installation. The local cache is `%USERPROFILE%\.cache\taniworld\p5c\c1\trt-4060-10.16.1.11`. Engine binaries, weights and DLLs stay off Drive. A replacement engine needs its own validated digest and comparison. Start REFe Preview still serves the separate BF16 preview under Bridge default.

Four decoder workers fill a reusable pinned RGB tensor. Every worker must finish before the next request can use the slots, even after corrupt input. The GPU gets fresh images, ego signals and a navigation command on every request. Only the positional embedding is constant for an unchanged rig. Calibration changes invalidate the graph and the embedding. The original model remains available for FP32 and the native offline command comparison. The simulator verifies the explicit profile, timestamps, engine identity, checkpoint, 64-way proposal index, score, 20 × 3 trajectory and bounded controls. The ZIP header stores engine selection and pacing. Plans report the actual backend. These consistency checks do not authenticate files.

## PC results

The [120-output run](../evidence/runtime-29.json) used 40 timed observations from 39 distinct four-camera inputs. Each timed observation used the recorded navigation command. The two alternatives were evaluated separately. Both live implementations reproduced **120/120** of the packed PC engine’s previous raw tensor digests and control vectors. Each matched 119/120 native proposals and 0/120 native digests. CUDA graph replay is an optimization of this particular FP16 engine. It does not restore FP32 precision.

| Local method | Median | p95 |
| --- | ---: | ---: |
| TensorRT FP16 | 182.47 ms | 189.26 ms |
| FP16 + CUDA graph | 180.16 ms | 186.62 ms |

These timings include JPEG processing through tracking after warmup. They exclude HTTP, rendering and recording. The difference between direct and graph execution is small compared with run-to-run variation. The [browser checks against the installed project](../evidence/runtime-browser.json) switched both camera calibrations, both faster modes and FP32 on one fixed tick. They verified graph invalidation and replay through tick 660. The live and shadow calls there were individual requests, not sustained live drives. Cold initialization and a changed rig can exceed the 400 ms live deadline. Use sync mode first.

## Faster simulated-clock acquisition

**Display steps** advances a control over six 60 Hz simulation ticks at the display cadence. **Fast capture** processes those six ticks immediately after the previous reply. It runs each physics and recording step and stops at the next observation. This trades intermediate display updates for higher acquisition throughput. The same 10 Hz camera clock and 20 Hz state clock remain in the recorded dataset.

[Watch the recorded front camera](../evidence/REFe-nav-2-11-trt-graph-fast-26.mp4). The video plays in simulation time. The Navigator test used Orchard Circle to Cider Lane with calibrated views, reference traffic and the original rolling law. Both trials used the same older renderer to isolate pacing. The first ran during development before the visual update. The second explicitly restored that renderer. The starting 11 seconds cover 40.158 m, no contacts and no emergency clamps. **The car was still driving 160.63 m short of B when the test stopped.**

| Schedule | Wall time through save | Real-time factor | Median reply | p95 reply | ≤ 400 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Display steps](../evidence/REFe-nav-2-11-trt-graph.json) | 42.48 s | 0.259 | 201.10 ms | 206.66 ms | 109 / 110 |
| [Fast capture](../evidence/REFe-nav-2-11-trt-graph-fast-26.json) | 36.85 s | 0.299 | 241.70 ms | 287.72 ms | 109 / 110 |

The [pairwise check](../evidence/runtime-pacing.json) recomputes interpolated percentiles from recorded latencies. The original run summaries selected the upper middle and discrete p95. All 444 JPEGs were byte-identical. All 221 states and all 110 predictions, including scores, paths, commands and controls, agreed after excluding wall timings. Both schedules missed 100 ms for every prediction. Wall time fell by 13.25% in one pair although the median response took longer.

[Fast capture part one](../evidence/REFe-nav-2-11-trt-graph-fast-26-1.zip) · [Part two](../evidence/REFe-nav-2-11-trt-graph-fast-26-2.zip)

Recheck the retained evidence with `node tools/pacing-proof.mjs`. For a new run, set TANI_PYTHON to the local CUDA environment and use `node tools/trip-refe.mjs 2 11 110 --engine=trt-graph --fast --disk`. The current renderer may change plans. The comparison-only --frozen flag requires the private development snapshot. The PC engine is distinct from the [DGX Spark experiment](iteration-27.md).


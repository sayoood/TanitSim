# Four synchronized cameras with configurable JPEG encoding

**Keep Standard selected for the initial drive.** Parallel workers reduced capture time on matched poses. Standard finished sooner in the 2.5 Hz road trial. Each trial followed a different trajectory, so the results do not establish which setting will finish a given trip sooner.

[Navigator settings](../evidence/REFe-nav-pool42-0-7-trt-graph-fast-ticks24-options.jpg) · [10 Hz run audit](../evidence/sync-comparison-42-6.json) · [2.5 Hz run audit](../evidence/sync-comparison-42-24.json) · [Earlier driving video](../evidence/TaniWorld-REFe-rates.mp4)

## Choosing a mode

Start the local simulator and REFe bridge. Use **Cameras → C1 · Calibrated** in Manual. Press **N** for Navigator, set Central Boulevard and Canal Passage and choose **REFe · synchronized**. The tested combination uses **FP16 + CUDA graph**, **Fast capture** and **Up to 1 GiB**. Under **Sync JPEGs** choose Standard or Parallel workers before clicking **Drive & record**. The same preference is available in Simulation settings. Chrome disables the parallel option if the browser lacks the required worker, canvas or Base64 support. Only synchronized planner frames use this preference. Recording-only frames between decisions already use workers where supported.

For a new session the planner defaults to 10 Hz. The simulation waits at each decision. With **2.5 Hz**, it holds each command for 400 ms of simulation time, which can increase collision risk. All four 960 × 512 images still record every 100 ms. The state rate remains 20 Hz and physics runs at 60 Hz. In the [turn tests](iteration-36.md), changing the rate changed the driving outcome. Keep Native FP32 for the reference. The half precision options run the image backbone in mixed precision and can change the selected plan.

## RTX 4060 results

These are four independent, cold-engine drives on the same straight 101 m request. Timing starts at Drive & record and includes saving. All four crossed the destination without contact, traffic clamps or substituted controls. All 620 requested decisions used the straight command. No reply met 100 ms. The 2.5 Hz runs only exceeded real time on average. Every initial call exceeded one second.

| Planner | JPEG option | Simulated / wall seconds | Real-time factor | Decisions | Median / p95 HTTP in ms | Replies above 400 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 10 Hz | [Standard](../evidence/REFe-nav-serial42-0-7-trt-graph-fast-ticks6.json) | 24.72 / 64.225 | 0.385× | 248 | 197.05 / 206.90 | 2 |
| 10 Hz | [Parallel](../evidence/REFe-nav-pool42-0-7-trt-graph-fast-ticks6.json) | 25.02 / 62.517 | 0.400× | 251 | 196.90 / 206.35 | 5 |
| 2.5 Hz | [Standard](../evidence/REFe-nav-serial42-0-7-trt-graph-fast-ticks24.json) | 24.15 / 19.945 | 1.211× | 61 | 188.00 / 211.50 | 3 |
| 2.5 Hz | [Parallel](../evidence/REFe-nav-pool42-0-7-trt-graph-fast-ticks24.json) | 23.85 / 21.353 | 1.117× | 60 | 194.45 / 203.72 | 1 |

The timing ratio is simulated seconds divided by wall seconds. HTTP starts before request serialization, after the JPEGs are ready. Percentiles use linear interpolation in the linked audits. The individual drive summaries pick the element at floor(q × count). The median remaining worker wait before HTTP was 11.20 ms at 10 Hz and 15.85 ms at 2.5 Hz. At 10 Hz the adapter took a median of 185.65 ms with Standard and 185.11 ms with workers. Seven warm requests across all runs experienced over 250 ms outside the adapter. The cause remains under investigation.

The [drive runner](../tools/trip-refe.mjs) opened 12 clips with 3,920 images and 1,958 state samples. Reintegrating the controls reproduced every sampled ego position to within a micrometre. The [comparison](../tools/sync-comparison.mjs) reassembled reversed clip lists, verified predictions and hashed every camera image. At 10 Hz the first eight camera sets matched. At tick 48 the left and rear JPEGs differed, with 77 and 51 changed decoded pixels. Steering first differed on that observation, state at tick 51 and proposal ID at tick 60. At 2.5 Hz the first difference was a recording-only frame at tick 42. The first different control came at tick 600. These independent drives cannot isolate the cause.

## Paired image tests

The [capture benchmark](../tools/batch-sensors.mjs) rotated all six orderings of three methods over 60 Orchard poses in dry, rain, snow and night conditions. Running the [fixed inputs](../evidence/batch-42.json) gave identical encoded bytes for every one of the 240 images in all three paths. The table uses nearest-rank percentiles. Its clock covers the scene update, four renders and production of the final JPEG data URLs. The deferred experiment keeps four staging canvases and serializes after rendering all cameras. It is a benchmark only.

| Capture | Median / p95 in ms | Faster than Standard | Median paired saving |
| --- | ---: | ---: | ---: |
| Standard | 41.4 / 64.5 | — | — |
| Deferred | 32.8 / 54.4 | 54 / 60 | 7.4 ms |
| Parallel | 26.5 / 43.4 | 56 / 60 | 14.6 ms |

A [separate test](../tools/same-rgb.mjs) rendered 60 archived poses once per camera, verified the lossless RGBA copies, and sent identical pixels into both encoders. [All 240 input pairs and all 240 JPEG pairs matched](../evidence/same-rgb-42.json) with zero retries. This is a finite Chrome test. The browser, GPU, camera pose and renderer may all influence a fresh acquisition.

The [worker pool](../src/sync-jpeg.js) transfers each bitmap once to one of three workers. The recorder and planner share the returned byte array. Dispatch waits for the whole rig in calibration order. An invalid reply, encoder failure or cancellation blocks dispatch. Waiting and inference share an eight-second synchronized timeout. Worker eviction also bounds outstanding recording tasks at 18 seconds. The 10 Hz trials preceded the final worker recovery changes. The 2.5 Hz drives and the identical-input test used the revised pool. [Regression tests](../tests/sync-jpeg.test.mjs) exercise stale callbacks, cancellation, retry accounting, malformed responses, deadline handling and eviction.


## TensorRT and ONNX

**Retain the installed engine.** The [experimental export](../tools/vision-export.py) accepts --half --packed --rotary. It represents the 48 query and key rotations using [ONNX RotaryEmbedding](https://onnx.ai/onnx/operators/onnx__RotaryEmbedding.html) at opset 23. The prefix uses identity rotations. The exporter checks both 32-channel halves of the original 64-channel rotation tables before reducing them. FP32 remains in the rotation, normalization and residual paths. The original packed query/key/value projection, input resolution and four-camera batch are unchanged. The [first run](../evidence/pc25-trt-vision16-packed-rope-l3.json) completed successfully.

The [alternating benchmark](../tools/compare-rope.py) loaded both hash-verified level 3 plans on the same RTX 4060. It reversed the order on successive observations. Both engines reproduced their own prior 120 raw output digests. The 40 timed observations per plan include serial decoding and the recorded navigation command. The two alternate decodes per observation only contribute to the output comparison. This offline harness differs from the bridge's pinned buffers and parallel JPEG decoding.

| Engine | ONNX nodes | TensorRT layers | Median / p95 in ms | Median network in ms |
| --- | ---: | ---: | ---: | ---: |
| Installed | 1,114 | 272 | 182.67 / 186.39 | 165.92 |
| Rotary candidate | 826 | 271 | 186.14 / 192.85 | 169.49 |

The [paired measurements](../evidence/rope-comparison-42.json) show the smaller graph took a median 3.81 ms longer and won only five pairs. The plans agreed on 120 proposal IDs, zero raw outputs and zero control triples, with a maximum planar waypoint change of 20.78 mm. Both matched 119 of 120 native FP32 proposal IDs and zero control triples. The largest displacement against native was 0.696 m with the installed engine and 0.694 m with the alternative. No model or engine weights are included in these reports.


The independent reviewer reproduced all four control histories, the aggregate counts and the engine comparisons. Against the 240 previously archived images, the rerender in the shared-pixel study matched 219 JPEGs. Comparing the two encoders on each new raster still gave 240 matches, including [a second test of the deployed application](../evidence/same-rgb-42-installed.json). The automated suite passed 178 tests.


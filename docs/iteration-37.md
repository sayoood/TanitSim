# Choosing a REFe precision mode

**Use native FP32 for reference results.** FP16 and mixed review remain experimental. A fresh closed-loop run exposed a change from light braking to throttle even with review enabled. Current PC inference does not meet a 100 ms deadline.

## Drive and inspect

1. Open **Start TaniWorld.cmd** and **Start REFe.cmd**. If an earlier REFe window is still running, close that bridge first so the new options load. Refresh the browser. The standard bridge defaults to native FP32.
2. In Manual, choose **Cameras → C1 · Calibrated**. Under **Settings → REFe engine**, pick the desired engine. For TensorRT, **Warm up engine** primes the vision stack with synthetic input. It never issues a driving command.
3. Press **N**. For an easier baseline choose **Central Boulevard → Canal Passage**. To reproduce the hard right turn select **Orchard Circle → Cider Lane**. Choose **REFe · synchronized**, **Fast capture**, a planner rate and **Drive & record**. The cameras remain at 10 Hz. [Rate guide](iteration-34.md).
4. In Replay, press **I**. On a review run, the current sample shows the engine used, the score difference and whether the native result replaced a proposal. [See the inspector](../evidence/REFe-nav-2-11-trt-review-fast-ticks24-review.jpg).

| Selection | What runs on the PC |
| --- | --- |
| Bridge default | The default of the active local service |
| Native FP32 | Original C1 model at full precision with TF32 disabled |
| TensorRT FP16 | Packed mixed-precision vision with the FP32 driving head |
| FP16 + CUDA graph | Same mixed model, captured GPU execution, best starting point for speed |
| FP16 + FP32 review | Graph first, then a complete native pass on the same packet when the two leading scores differ by at most 0.0001 |

The last option is available for synchronized experiments only. It never retries on a stale image or substitutes an earlier control. On failure it propagates the request error. Changing cameras invalidates the calibrated graph. [Mode validation](../src/engines.js) · [Local inference](../tools/trt_runtime.py) · [Engine setup](iteration-29.md). The runtime is pinned to the existing PC engine, software versions and RTX 4060. A TensorRT engine built on this PC cannot be assumed portable to the Spark.

## A fresh roundabout drive

[Browser log](../evidence/REFe-nav-2-11-trt-review-fast-ticks24.json) · [All 74 native comparisons](../evidence/route-audit-37-review.json) · [Geometry](../evidence/turn-mesh-37.json) · [Per-decision trace](../evidence/turn-2-11-24-review37.json)

On a new closed loop with 2.5 decisions per simulated second, the bridge rechecked ticks 192 and 240 in native FP32. Neither selected proposal changed. The 74 right-turn requests generated 1,184 camera images and 591 recorded states. The simulation took 29.88 wall seconds through save for 29.52 seconds of motion. At 89.07 m the front tire met the exit splitter. The last accepted pose had zero intersecting triangles. At tick 1771 two tread triangles intersected the island nose. The drive ended with contact. There were no emergency clamps.

I reran the original model and the graph separately on each stored observation. The combined mode matched 70/74 native indices and two native control vectors. The four changes outside the review threshold were as follows.

| Tick | Score gap | Mixed → native index | Maximum selected waypoint difference |
| ---: | ---: | ---: | ---: |
| 336 | 0.000132 | 51 → 22 | 1.131 m |
| 1080 | 0.000121 | 50 → 58 | 0.897 m |
| 1104 | 0.002062 | 17 → 0 | 1.204 m |
| 1416 | 0.000248 | 38 → 35 | 0.762 m |

At tick 336 the mixed tracker requested 0.01693 throttle. Native FP32 requested 0.00403 brake. Neither output should be interpreted as measured pedal travel. The offline comparison reuses the same recorded observations, so it cannot identify the cause of the eventual collision.

Open [part 1](../evidence/REFe-nav-2-11-trt-review-fast-ticks24-1.zip), [part 2](../evidence/REFe-nav-2-11-trt-review-fast-ticks24-2.zip) and [part 3](../evidence/REFe-nav-2-11-trt-review-fast-ticks24-3.zip) together in Replay. [Forward and backward seeks](../evidence/REFe-nav-2-11-trt-review-fast-ticks24-labels.json) switch the engine text between FP16 and native correctly.

## Earlier offline measurements

The trigger is an experimental score heuristic chosen after seeing Orchard results. It has no calibrated confidence interpretation. The original C1 score multiplies two sigmoid terms by a weighted average of three more. Small numerical differences can switch the maximum of the 64 candidates. The test records the top-two difference, candidate IDs, maximum path separation, engine fingerprint and actual source of the applied command.

| Input set | Rechecked | Native index agreement | Exact control vectors | Median / mean / p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Orchard 36 | 4 / 76 | 76 / 76 | 4 | 179.8 / 248.2 / 566.4 |
| Museum 34 | 3 / 154 | 154 / 154 | 4 | 180.9 / 205.3 / 192.8 |
| Straight crossing 31 | 82 / 246 | 246 / 246 | 82 | 183.6 / 581.1 / 1388.7 |

These are [warmed runtime measurements](../evidence/review-bench-37.json), including input decoding and command construction, excluding rendering, HTTP, warming and reading the ZIP files. The [runner](../tools/review-bench.py) checked every selected path, score, index and control against earlier independent results for the same packet. The 89 extra calls corrected three indices. Across 476 observations the median was 182.2 ms and p95 was 1,386.6 ms. None finished under 100 ms. The largest remaining difference in the selected XY path was 57.53 mm. All 82 straight-road reviews retained the mixed candidate.

A [separate comparison](../evidence/review-fixture-37.json) tested 40 camera sets under three navigation commands each. Eleven rechecks corrected one known alternate right turn at tick 1800. All 120 selected indices matched native with 11 exact control vectors. Requiring over 0.5 m separation between the two leading trajectories as an extra condition would have reduced the rechecks to four here and from 89 to 43 above. That filter has not been enabled. It would leave the four misses in the fresh run unresolved.

Independent review found a stale Replay label after seeking, historical benchmark assumptions about the new engine and a missing explicit-selection check for custom responses. These have been addressed. All 154 automated tests passed. The independent score stays at 80/100 cumulative and 72.5/100 without past endurance credit. Neither exact equivalence to native nor sustained 10 Hz driving has been achieved.

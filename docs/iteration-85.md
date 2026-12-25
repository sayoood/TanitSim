# 85 · Transporting four camera images to REFe

[Watch front and rear cameras](../evidence/TaniWorld-drive85.mp4) · [Keyboard recovery film from 0.84](../evidence/TaniWorld-turn84.mp4) · [Review the measurements](../evidence/summary85.json)

## Driving the Q4

Save any recording before reloading [TaniWorld](http://127.0.0.1:4173/). Press **K** for keyboard driving. At a standstill with no collision warning, check the crossing, release the brake and use **↑** or **W** to move. Steering alone changes wheel angle. If the HUD reports tyre contact, release the throttle and steering, stop, tap **X** for reverse and follow the steering prompt. **Hold Z** applies only when prompted at rest. Check behind, back away with **↑** or **W**, brake to rest, tap **X** for Drive and allow more room on the second approach.

The [installed Chrome exercise](../evidence/arrows85.json) tested the [Central Boulevard stop](../evidence/arrows85-8340.jpg) at the same clock reading as the screenshot. The Q4 travelled [33.08 m over four seconds](../evidence/arrows85-8580.jpg) with zero contacts on that approach. In two tighter approaches, each with a real curb contact, it reversed 2.118 m in the first second of reverse throttle. The [alignment prompt](../evidence/arrows85-8478.jpg) and [reverse prompt](../evidence/arrows85-8512.jpg) use the driver's keys. Releasing ↓ while keeping ↑ pressed moved the car 13.9 cm in 0.25 s. All 527 sampled motion states matched [build 0.84](iteration-84.md). The original screenshot lacks input history, so the exact cause of that stop remains uncertain.

## What changed

After saving any active session, restart **Start REFe** to pick up the new Python bridge. Manual keyboard driving needs no model service. Existing JSON clients still work. The native FP32 default, camera calibration, capture schedule, tracker and engine selection remain unchanged. Live requests still have a 400 ms dispatch deadline. The warm-up button is important before starting live TensorRT.

* The [bridge](../tools/bridge.py) allows up to twelve readers on loopback. A single owner thread initializes the model and serializes every inference and warm-up. An idle browser connection no longer has to time out before a second connection can submit a request. Failed responses close their connections. Concurrent drivers can still queue behind inference.
* Chrome negotiates the format with an explicit response header. The [packet writer](../src/observation-wire.js) uses a four-byte TWJ1 identifier, a little-endian uint32 UTF-8 metadata length and four uint32 JPEG lengths. The metadata and four complete JPEGs follow in front, left, right, rear order. Each request is self-contained. No cropping, re-encoding, downsampling or temporal reuse occurs during transport. Existing JPEG compression is lossy.
* The recorder can share the same buffers as the dispatcher. A failed request never triggers a second submission for the same tick. The recording stores the format and body byte count with the result. Import checks these fields for new external recordings. Older recordings remain readable.

## Matched measurements on the RTX 4060

In the [socket test](../evidence/wire85-sockets.json) an idle connection was opened 45 ms before each runtime query. Across five trials per listener the median query time fell from **959.28 to 1.20 ms**. This deliberately triggers the failure mode. Its frequency in normal driving is unknown. Four simultaneous requests with four additional idle or partial connections went through one owner. Thirteen malformed, unavailable or disallowed requests were rejected.

The [Chrome test](../tools/wire85.mjs) used a warmed TensorRT CUDA graph with mixed precision and a single instance of the production server. At 26 saved poses it used both original spray variants. It alternated which format was submitted first. The clock includes packing the observation, local HTTP, inference and response validation. Input rendering, JPEG encoding, automation and archive I/O are excluded. Both paths started from identical camera data URLs. This isolates format choice on the new server. The first pair was also sent once for warm-up and excluded from timing.

| Metric across [52 pairs](../evidence/wire85-pairs.json) | JSON | Binary |
|---|---:|---:|
| Total POST body bytes | 38,775,084 | 29,126,776 |
| Request median / p95 in ms | 177.50 / 186.70 | 176.90 / 182.40 |
| Model-reported median / p95 in ms | 169.16 / 174.07 | 168.41 / 173.36 |
| Request minus model median / p95 in ms | 8.36 / 10.05 | 8.45 / 9.56 |

Binary saved **24.88%** of request bytes. The paired residual improved in only 26 of 52 cases and the median change was 0.02 ms slower. This gives no reliable steady-state latency gain. Every selected index, trajectory point, score and control matched across both paths and the [archived mixed engine output](../evidence/infer84.json). The [installed repeat](../evidence/wire85-installed.json) checked six of those pairs. This measures transport parity within the same engine. The earlier FP32 comparison had one winner disagreement in 52 packets and no identical complete output hashes.

## Closed-loop evidence

The [rain trial](../evidence/stone85-rain-review.json) used the experimental shoulder tracker with mixed TensorRT, Q4 dynamics and four 960 × 512 images at each of 301 decisions. The driver covered 187.29 m of unmarked road with no contact or emergency traffic clamp. The smallest measured side margin was 40.3 cm. The [separate shoulder estimator](../evidence/stone85-rain-edge80.json) repeated all 301 measurements with 3.06 cm p95 absolute error against simulated geometry. The controller adjusted steering **250 times** and kept each selected candidate. The car was still driving when the test stopped. The route command stayed straight.

The film plays at simulation speed. Thirty simulated seconds took 71.71 wall seconds. Median / p95 inference took 170.20 / 175.95 ms, and requests took 180.0 / 186.4 ms. The first request took 1,348 ms with initialization. **Zero of 301** inferences met the 100 ms goal. The trial demonstrates assisted tracking on one road. Unassisted navigation, real-time operation and camera equivalence to real driving remain open.

Open the four parts together in Replay. [Part 1](../evidence/stone85-rain-1.zip) · [Part 2](../evidence/stone85-rain-2.zip) · [Part 3](../evidence/stone85-rain-3.zip) · [Part 4](../evidence/stone85-rain-4.zip)

## Reproduction and checks

Run `node tools/review85.mjs` to recheck the archived evidence offline. The [checker](../tools/review85.mjs) verifies the engine and checkpoint identifiers, the film hash, matched outputs, all four archive hashes, 601 reverse-order replay states, 1,204 JPEG hashes against the [bridge trace](../evidence/stone85-rain-trace.jsonl) and the reconstructed body sizes totalling 168,592,103 bytes. Both staged and installed Node suites passed 328 of 328 checks. Five Python tracker tests passed. The [wire tests](../tests/wire85.test.mjs) cover fallback, cancellation, recording and malformed input. The [socket test](../tools/wire85.py) uses disposable loopback ports. To collect fresh drives use a unique name with [run77](../tools/run77.mjs), flags `--experiment=edge --weather=rain --wire --check` and the local C1 environment.

All model work used the PC. The bounded, read-only DGX status check reported shared use with another project's active extraction lease at 96% GPU use. No remote job or file was created, changed or removed. No model weights, serialized engines or credentials were deployed. The next performance investigation should time the vision backbone separately from the remaining planner and image decode. Altering the wire format alone cannot close a 70 ms inference gap.

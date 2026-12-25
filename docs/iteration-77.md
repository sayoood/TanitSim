# 77 · Steering on Stone Lane

[Watch the front cameras](../evidence/TaniWorld-stone77.mp4) · [Explore all drives offline](../evidence/TaniWorld-stone77.html) · [View the measurements](../evidence/summary77.json) · [Watch the keyboard recovery](../evidence/TaniWorld-keys76.mp4)

## The reported keyboard stop

On Central Boulevard the Q4 could stall while the tires were still clear of the curb. An earlier check extended the mirror-width body down to the road. At a real tire stop, automatic centering could also rotate a wheel into the curb and undo the first reversing step. Builds [0.72](iteration-72.md) and [0.73](iteration-73.md) changed the contact check and retained the wheel angle during initial recovery.

I ran the [Chrome keyboard test](../tools/key76.mjs) again from the installed build 0.76, with the original traffic enabled. The [new log](../evidence/keyboard77.json) matched all 355 sampled states from [study 76](iteration-76.md). After the 02:19 stop, the Q4 drove 33.08 m through the turn in four seconds. The tighter approach touched a real curb, reversed 2.12 m and returned to Drive. These reconstruct the screenshot. We do not have the original key trace.

Save any recording before reloading [TaniWorld](http://127.0.0.1:4173/). Press **W** to drive and **D** to steer right. At actual tire contact, release power, check behind and tap **X** while stopped. Confirm **R**. Use **W** briefly to back out, follow any steering cue, brake with **S** and tap **X** once stopped to return to Drive.

## Scope of the REFe test

The Q4 with A6 cabin drove the first 30 simulated seconds of the 1,219 m route from Stone Lane to Market Crossing, or until impact. The browser captured four calibrated 960 × 512 JPEGs per decision. C1 received camera images, signed ego motion including actual steering and a discrete command. The command stayed straight on this bend. Each response controlled six 60 Hz simulator ticks. Each full run includes 301 observations from 0 to 30 s. The last observation has no subsequent physics step. The film holds each observation for 0.1 s including the last one.

Only the experimental controller outside C1 saw the route, and only in the explicitly assisted tests. Its 29 points at half-metre intervals used exact position, heading and station from the simulator. No traffic state, collision geometry, lane width, future vehicle motion, camera brake or built-in driving policy was supplied to steer the car. All road elements, traffic and collisions remained active. These controller changes live in the test harness. The regular REFe bridge, Manual and Navigator defaults remain unchanged.

The [existing test](../tools/cases.mjs) requires at least 100 m, unmarked road, every body corner within the right half of the narrow road at every physics step, route error under 1.85 m, no collision, no emergency traffic clamp and an acceptable trip state. Clearance uses the nearer of the road centre and the outer edge. It does not measure distance to other vehicles. A pass here establishes a short assisted drive on one road. It leaves full-route and unassisted performance open.

## What changed

* **Standard feedback** uses the unmodified short-horizon controller and DDC ranking. The vehicle slowed to 0.13 m/s, and a body corner crossed the road centre after 9.08 s.
* **Acceleration preview** estimates forward acceleration as twice the displacement beyond constant speed divided by squared horizon. It takes the smaller value at 2.4 and 3.2 s, caps the addition at 1.25 m/s², and requires positive, consistent progress below 8 m/s. All subsequent experiments retain this feature. The audit checks every original brake request on each run's own observations.
* **Heading estimate** derives curvature from predicted yaw and chord length, using the median of up to seven supported points. It uses only the winning C1 trajectory. This delayed the failure but still resulted in a vehicle contact.
* **Route ranking** scores the predicted position at steering lookahead against the localized route. Alternatives must retain at least 88% of the top score and satisfy separate score limits. Near the impact, the desired normalized steer was 0.301 and the most rightward of 64 proposals supplied 0.057. Reselection alone could not supply the necessary turn.
* **Route ranking with steering** adds an explicit bound of ±0.012 normalized steering around the route pursuit command. The video compares this method with standard feedback on traffic seed 42. A reselected path and a steering correction may occur in the same decision.
* **18 cm threshold** always retains the winning path. It substitutes route steering when the estimated lateral miss at lookahead exceeds 18 cm. This estimate uses the constant-curvature circle through the target. It is not a guaranteed bound on actual lane deviation.
* **Steering rate limit** retains the winner, applies the ±0.012 steering band and bounds changes relative to the measured wheel angle. The approximate 1.1 m/s³ target applies only to the steering contribution at constant speed. Measured lateral jerk also depends on the evolving speed.


## Results

| Method | Seed | Distance, m | Min. clearance, m | Reselections | Steering corrections | p95 absolute lateral jerk, m/s³ | Test |
|---|---:|---:|---:|---:|---:|---:|---|
| [Standard feedback](../evidence/stone77-direct-review.json) | 42 | 19.94 | -0.848 | 0 | 0 / 301 | 0.09 | Fail |
| [Preview](../evidence/stone77-preview-review.json) | 42 | 55.95 | -1.941 | 0 | 0 / 114 | 0.49 | Contact |
| [Heading estimate](../evidence/stone77-heading-review.json) | 42 | 91.15 | -1.242 | 0 | 0 / 153 | 1.49 | Contact |
| [Route ranking](../evidence/stone77-guided-review.json) | 42 | 54.13 | -1.001 | 85 | 0 / 116 | 0.80 | Contact |
| [Ranking + steering](../evidence/stone77-corridor-review.json) | 42 | 151.94 | 0.325 | 202 | 195 / 301 | 0.27 | Pass |
| [Ranking + steering](../evidence/stone77-seed841-review.json) | 841 | 153.54 | 0.326 | 198 | 202 / 301 | 0.31 | Pass |
| [18 cm threshold](../evidence/stone77-guard-review.json) | 42 | 155.21 | 0.255 | 0 | 117 / 301 | 4.34 | Pass |
| [18 cm threshold](../evidence/stone77-guard841-review.json) | 841 | 152.04 | 0.268 | 0 | 126 / 301 | 4.49 | Pass |
| [Steering rate limit](../evidence/stone77-slew-review.json) | 42 | 152.93 | 0.325 | 0 | 284 / 301 | 0.26 | Pass |
| [Steering rate limit](../evidence/stone77-slew841-review.json) | 841 | 160.05 | 0.325 | 0 | 284 / 301 | 0.26 | Pass |

**Unassisted C1 still failed.** Six assisted runs passed. The 18 cm threshold made the fewest direct steering corrections among the successful methods. Switching abruptly between the model and map raised the 95th percentile of absolute lateral jerk to 4.34–4.49 m/s³. This estimate uses successive 10 Hz ego accelerations. It does not measure continuous peaks or compare equal speeds. In particular, standard feedback barely moved.

The rate-limited approach brought this estimate down to 0.26 m/s³ on both seeds and travelled 152.93–160.05 m. It overrode steering in 284 of 301 decisions each time. For evaluating the model, keep standard feedback as a control and report the full intervention count beside every assisted drive. For studying smooth motion, use the rate-limited case as a comparison. None of these trials establishes generalization or autonomous operation in real traffic.

![Offline inspection of the original front camera and predictions](../evidence/stone77-inspect.jpg)

## Throughput

The RTX 4060 ran the existing TensorRT FP16 vision engine, CUDA graphs and FP32 planner. The [aggregate](../evidence/summary77.json) covers 2,490 decisions, 9,960 original JPEGs and 159,360 trajectories. Median runtime-reported inference including JPEG decoding was **170.56 ms**. Browser request latency including trace logging measured **181.2 ms median and 188.2 ms p95**. It excludes rendering and capture before sending the request. Zero requests finished in under 100 ms. Full runs needed about 67–69 wall seconds for 30 simulated seconds, excluding initial browser startup. The 10 Hz video reflects the simulation clock.

These are mixed-precision runs. There was no new FP32 equivalence test. [Study 76](iteration-76.md) saw the same selected indices on 41 paired observations but different raw outputs on all 41. No zero-loss or real-time claim follows from the steering tests.

## Verification and replay

The [independent JavaScript review](../tools/review77.mjs) hashes each recording part, checks each JPEG against the bridge input, checks the raw model output digest and reruns the recorded commands through the same simulator from the saved initial configuration. It reconstructs the original score and controller, independently computes every experimental correction and compares every recorded pose, signed ego input and command to replay. It checks contacts and lane margins on all physics ticks, including any between the last camera frame and impact. Shared simulation physics and a shared recording source limit the independence of this check. Hashes check consistency within this set of files.

Each case has a run JSON with ZIP filenames and hashes, a review JSON with the decision series, a trace JSONL and a binary file of C1 outputs. Each decision occupies 16,896 bytes. Read as little-endian float32 with shape 64 × 66. Each candidate contains 20 triplets of forward distance, left distance and yaw, then six logits. The first four JPEGs and first candidate tensor matched across all trials. Traffic seeds varied later traffic motion on the same road. No model weights or engine files are in the evidence.

Use the [offline viewer](../evidence/TaniWorld-stone77.html) to scrub the original front JPEG samples, compare the selected and winning paths, and jump to a boundary crossing. Inspect the complete 10 Hz stream through **Replay** by importing the ZIP parts of one run together in their numbered order. The ordinary replay UI may identify the underlying tracker by name alone. Consult the run JSON and the plan's `experiment` field before attributing any result to REFe. The [video manifest](../evidence/stone77-video.json) gives stream hashes, duration and frame count.

### Reproduce

Run from the project directory with Node 24, Chrome, Playwright Core and FFmpeg. The [test driver](../tools/run77.mjs) needs the verified local Python C1 environment and RTX 4060 plan used by [the runtime](../tools/trt_runtime.py). Use a new run name and leave port 8787 free. The first two commands below run a fresh experiment. The remainder rebuild the supplied study from its original recordings and candidate outputs. The test bridge only allows the specific loopback browser origin. Set `TANI_PYTHON` if the reference environment is outside the default Python path.

```powershell
node tools/run77.mjs --disk --name=my-stone-test --experiment=corridor --seed=42
node tools/review77.mjs my-stone-test
node tools/review77.mjs stone77-direct stone77-preview stone77-guided stone77-heading stone77-corridor stone77-seed841 stone77-guard stone77-guard841 stone77-slew stone77-slew841
node tools/summary77.mjs
node tools/index77.mjs
node tools/view77.mjs
node tools/encode77.mjs
node --import ./tools/test-imports.mjs --test tests/*.test.mjs
```

The [test bridge](../tools/candidates77.py), [path tracker](../tools/horizon77.py) and [route tests](../tools/ranker77.py) leave the checkpoint, training and production control code unchanged. The simulator still served 0.76.0 on port 4173 during verification. The installed regression suite passed 301 of 301 tests. These experiments used the local RTX 4060. There was no Spark session in this study.

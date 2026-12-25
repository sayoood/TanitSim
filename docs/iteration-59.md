# Market right turn with the Q4 tire profile

[Watch both Q4 drives](../evidence/TaniWorld-tires59-turn.mp4) · [See the curb geometry](../evidence/market-footprint.png) · [Inspect the controls](../evidence/tires59-turn.json) · [Compare with REFe alone](iteration-58.md) · [Original six driving tests](iteration-54.md)

**The assisted Q4 stopped for red, crossed on green and missed the turn criteria.** It covered 78.36 m in 80 simulated seconds with no contact or emergency traffic clamp. The exit requires x > 37 m on Promenade, a heading within 0.32 rad of east and a straight instruction. It reached x = 33.33 m. Peak route error was 6.13 m against a strict limit of 1.85 m. At the final sample the car was still moving at 1.02 m/s, with 145.70 m of route remaining.

## What stopped the earlier drive

The previous check used a rectangle around the car against a straight edge at the junction. The new option uses the rolling tire profiles under the highest part of the 151 mm sidewalk tile and the visible rounded outline. The Q4 body clears this plane in the static model. The change applies at the four Promenade corners at Market and North Gate. Other vehicle contacts, other road edges and scoring remain unchanged.

[Same-input reconstruction](../evidence/market-footprint.json) reapplied the two archived Q4 control sequences from build 0.58 at 60 Hz. For the assisted car the rectangular rule stopped the drive at tick 2085. The modeled rear right tire cleared the tile by 11.71 mm at the rejected pose. The smallest sampled gap on the way there was only **0.87 mm** at tick 2057. Steering, ground level, finite sampling and the mesh all limit this estimate. It is not a real-world clearance guarantee. The unassisted car hit vehicle 351 at tick 734 with either rule. No future commands were invented after either recording ended.

![Corner clearance in plan view](../evidence/market-footprint.png)

## Two fresh drives

Both used route 9 → 8, the supplied Q4 exterior and A6 interior, the same checkpoint and calibrated four-camera preset, Short horizon + DDC, Near + far side, standard JPEGs and synchronized 10 Hz. The camera brake estimated the main signal from the front image and could change only the pedals. REFe controlled steering throughout. Ground truth was used for evaluation. All times in the video are simulation time. The earlier stream holds its final image after contact.

| Result | 40 s test | 80 s test |
| --- | ---: | ---: |
| Distance | 59.70 m | 78.36 m |
| Time stopped on red | 5.40 s | 5.45 s |
| Crossing on green, tick | 1222 | 1194 |
| Peak route error | 1.33 m | 6.13 m |
| Contact / traffic clamps | 0 / 0 | 0 / 0 |
| Pedal overrides / decisions | 85 / 400 | 87 / 800 |
| Median / p95 browser latency | 185.0 / 193.8 ms | 194.2 / 204.9 ms |
| Replies within 100 ms | 0 | 0 |
| Simulation seconds per wall second | Unavailable | 0.363 |
| Complete turn | Failed | Failed |

The [40 s test](../evidence/short59.json) was recovered from all five saved ZIP parts after its runner was interrupted. The [80 s test](../evidence/Assist59Check-tires-q4-pane-side-boulevard-serial59-9-8-repeat-trt-graph-fast-ticks6.json) was a separate launch. It took 220.128 s through saving. The first changed camera and predicted trajectory against the assisted 0.58 drive occurred at tick 48. Position first changed at tick 54. Differences between live launches cannot be attributed solely to collision geometry.

## Why the car crawled

The Q4 started braking at 7.5 s, waited about 3.56 m before the line, released at 16.2 s and crossed at 19.9 s. The brake changed 87 pedal requests, with no full-brake request. On all 600 decisions strictly after the crossing it made zero changes. The steering suppression for unsupported short paths was inactive on all 600.

[Per-decision analysis](../evidence/q4-progress59.json) reconstructs the tracker target from the predicted 0.2–0.6 s displacement. After crossing, median target and measured speeds were 0.548 and 0.546 m/s. Over the 428 straight instructions they were 0.446 and 0.460 m/s. The tracker followed a very low near-term demand. This does not isolate whether the learned trajectory, choice of horizon or their feedback loop caused the crawl.

### Did the right instruction end too early?

At 37.2 s, the first straight instruction, the car had turned 63.52° toward an eastbound lane. To test command sensitivity, [the offline experiment](../tools/turn-command59.py) kept the four original JPEGs, ego state and calibration fixed and changed only the command. The first ten samples cover the next two seconds at 0.2 s spacing. Another 21 cover the remainder every two seconds. Each original mixed-precision evaluation exactly reproduced the recorded winning index, score, DDC, trajectory and raw control triple.

| Paired observations | Changed proposal | More right steering | Median change in normalized steering | Median change in target speed |
| --- | ---: | ---: | ---: | ---: |
| Mixed precision, first two seconds | 10/10 | 6/10 | +0.0183 | +0.0337 m/s |
| Mixed precision, later | 21/21 | 17/21 | +0.0413 | +0.0159 m/s |
| Native FP32, subset of both periods | 11/11 | 8/11 | +0.0355 | +0.0189 m/s |

[All paired outputs](../evidence/turn-command59.json) show that the command influenced planning. The median speed effect was small, and a right command sometimes produced less right steering. This offline experiment cannot establish how the car would drive with later command release. Reproduce with `python tools/turn-command59.py` in the local REFe environment.

### Closed driving from the same observation

[Watch both continuations](../evidence/TaniWorld-fork59.mp4) · [Inspect decisions and camera hashes](../evidence/fork59.json)

Starting from the saved 372 commands, both simulations reproduced the pose at 37.2 seconds. All four initial JPEG hashes agreed with each other and the archive. From then on both branches rendered the scene, ran REFe and advanced 60 Hz dynamics independently. A second integration checked the state and every applied control, including the camera brake. It changed no post-split commands.

* Existing timing switched to straight at tick 2232. The car exceeded 1.85 m error at 50.03 s and reached x = 33.18 m at the 80 s cutoff. Peak error was 6.09 m. The 428 fresh calls took 193.1 ms median and 200.6 ms p95.
* The experimental instruction stayed right until the heading reached 80° or the car travelled east another two wheelbases. The distance condition ended the 98 additional right instructions at 47.0 s with 75.32° heading and 1.85 m error. The car went off route at 77.52 s and x = 33.46 m. Peak error was 6.17 m. The 404 fresh calls took 191.1 ms median and 201.2 ms p95.

Neither continuation passed. Both had zero contacts, zero traffic clamps and zero replies within 100 ms. Camera variation can compound once the branches diverge. We retained the existing command timing. This was a matched continuation from a recorded start, not two independent complete trips. Reproduce in the REFe environment with `node tools/fork59.mjs` then `node tools/fork-film59.mjs`. The latter verifies every input JPEG in the two front streams before encoding.

## Replay and reproducibility

Before starting a trip, select **Simulation settings → Q4 junction curbs → Tire profile · experimental** with the Q4 active. The body box remains the default. Choose **Short horizon + DDC** and set **Weather & time → Main signals → Near + far side**. Enable **Camera brake** in synchronized REFe Navigator to reproduce these assisted runs. It is off by default. Camera braking is a separate simulator feature. Unassisted C1 crossed on red in the [previous comparison](iteration-58.md).

To inspect the 80 s run in Replay, import all eight numbered ZIPs beginning with `Assist59Check-tires-q4-pane-side-boulevard-serial59-9-8-repeat-` in the evidence directory together. The original drive log ended before a browser reopen confirmation. A [fresh browser session](../evidence/replay59.json) loaded all eight files through Replay with 1,601 states and 3,204 images. It selected all four channels, reached the last set, [checked the final decision](../evidence/replay59-4794.jpg) and [sought back to the stop](../evidence/replay59-774.jpg). Independent 60 Hz integration of 4,800 updates reproduced positions within 8 × 10⁻¹⁴ m and matched all navigation commands.

The PC used an RTX 4060, TensorRT mixed FP16 vision, CUDA graphs and an FP32 planner. The 80 s run had median / p95 inference times of 179.57 / 187.49 ms. The browser latencies include dispatch. Neither native equivalence nor real-time throughput is established. The DGX Spark was left undisturbed.

The simulator suite passed 235 tests. Reproduce the analysis with the existing recordings in the project directory.

```powershell
node tools/market-footprint.mjs
node tools/market-plot.mjs
node tools/short59.mjs
node tools/signal-review.mjs --tires59 turn
node tools/market-pace.mjs
node tools/quick-film.mjs --tires59 turn
node tools/replay59.mjs --disk
```

The plot and Replay checks use Chrome. The film uses FFmpeg. The optional paired command test uses the local model and engine.

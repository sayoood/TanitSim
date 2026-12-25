# 0.85.1 · A second chance to steer away from the curb

[Compare the installed builds in Chrome](../evidence/TaniWorld-retry85.mp4) · [See the complete turn](../evidence/TaniWorld-turn84.mp4) · [Check the results](../evidence/summary-retry85.json)

## Getting moving again

Save any active recording and reload [TaniWorld](http://127.0.0.1:4173/). Press **K** for keyboard control. When the crossing is clear and the Q4 is stopped in Drive with no contact warning, release the brake and use **↑** or **W** to move. Steering alone changes wheel angle.

If you touch the curb, release the accelerator, brake to rest, tap **X** and check for **R**. If the car stops again while backing out, keep it in reverse and read the prompt.

* **Hold Z** means release the steering and accelerator and hold Z at rest until the HUD gives the reverse prompt. Then release Z.
* **Hold →** or **Hold D** means hold that direction through the reverse manoeuvre. Follow the indicated direction if it differs.
* Check behind and use **↑** or **W** briefly to reverse. Brake to rest, tap **X** for Drive and give the corner more room. Check traffic and pedestrians yourself. The steering guide evaluates static curb clearance only.

## Reproduction

The screenshot shows 0 km/h in Drive at 02:19. It cannot establish the exact key history. [Three reproduced approaches](../evidence/repeat85.json) still match all 527 previous motion samples. The clear approach covered 33.08 m in the next four seconds. This test extends those cases with a common driver error.

At the first Central Boulevard corner, the Q4 catches the front right tyre, rolls forward briefly, brakes and selects reverse. The driver misses the initial alignment prompt and tries to reverse immediately. After just **1.04 cm**, the tyre catches the curb again. The earlier alignment logic assumed the first contact was still relevant. After a second contact in reverse, the prompt went away and pressing Z did nothing.

The [updated keyboard handler](../src/keyboard.js) recognizes a second front tyre contact while reversing. It asks for accelerator release when needed, checks available steering and allows explicit alignment at rest. It checks full-lock options first. If necessary it searches intermediate steering angles, refining the step to 0.0015 rad when the first pass finds no solution. One regression has a usable interval around 0.292 to 0.300 rad. The steering actuator remains limited to 1.55 rad/s. Neither pedal nor vehicle position is set by the recovery key.

For each proposed arc the handler first checks widely spaced samples for early rejection. A successful arc must still clear all 90 positions over 2.25 m. At rest it can retain a checked target while the steering angle moves toward it. A new alignment starts its own 2.25 m hold distance. Otherwise a previous retreat of nearly two metres could consume most of that allowance. The ordinary contact checks remain active at every physics step.

| Installed test | [0.85.0](../evidence/retry85-before.json) | [0.85.1](../evidence/retry85-verified.json) |
|---|---:|---:|
| Movement while aligning | 0 m | 0 m |
| Wheel angle after holding Z | 0° | 6.02° |
| First second of renewed reverse throttle | 0 m | 2.118 m |
| Total contact onsets | 3 | 2 |
| Emergency traffic clamps | 0 | 0 |
| Final gear at rest | Drive | Drive |

The [driver test](../tools/retry85.mjs) used Chrome keyboard events, ordinary traffic and fixed physics ticks on port 4173. The video plays at half simulation speed. Both runs use identical inputs and poses up to the alignment request. The improved run ends after shifting back into Drive. The [earlier complete turn](iteration-84.md) used the first prompt successfully.

## Stress test and review

The [simulation sweep](../tools/second85.mjs) selected all 256 approaches in [the earlier timing sweep](iteration-83.md) where a steering action was recommended. It deliberately skipped the first instruction, tried reversing, waited 230 ticks on the brake, then followed the new cue. These are isolated curb tests without traffic. The first implementation cleared [240 cases](../evidence/second85-interim.json), with 14 further contacts or short retreats and two missing steering cues. After the distance and angle fixes, [all 256](../evidence/second85.json) reversed over two metres in one second without an additional contact after following the retry cue. The aligned option was used 174 times and held right steering 82 times. The numbers are coverage of these scripted cases. They cannot establish success in every possible pose or with traffic blocking the way.

The [regression tests](../tests/retry85.test.mjs) include delayed requests, missing Z input, changed contact types, nearly exhausted holds and narrow clearance. The staged and installed suites each passed all 332 tests. Run `node tools/review-retry85.mjs` to verify the archived evidence. The [offline checker](../tools/review-retry85.mjs) compares the actions and poses, movie hash, prior 527 samples, the two sweeps and the raw network output hashes.

## Timing the vision model

The [stage profiler](../tools/stages85.py) replayed all 301 original four-camera observations from [the rain drive](iteration-85.md) offline on the RTX 4060. It uses [CUDA external event records](https://docs.nvidia.com/cuda/archive/12.9.0/cuda-runtime-api/group__CUDART__TYPES.html) before and after the image backbone inside the captured graph and at its outer boundaries. Four warm-up runs preceded measurement. Hash comparison and reading the ZIPs occur outside the timer.

| Measured interval | Median in ms | p95 in ms |
|---|---:|---:|
| Graph input preparation | 0.58 | 0.81 |
| Vision backbone | 154.75 | 159.89 |
| Remaining planner graph | 12.06 | 12.84 |
| Outside the graph, including CPU image decode, transfers and result retrieval | 7.30 | 8.47 |
| Entire instrumented policy call | 174.82 | 180.45 |

The [timing log](../evidence/stages85.json) stores each interval and the hash of 64 trajectories and their six scores. All 301 hashes matched the original **mixed TensorRT** drive. This checks repeatability with instrumentation on the same PC. It does not establish native FP32 parity. The uninstrumented synchronized run measured a 170.20 ms inference median. These are separate workloads. Individual percentiles need not add up.

The fastest measured vision pass alone took 147.86 ms. For each packet we divided its vision time by the remaining budget after holding all other policy work fixed. Meeting 100 ms per policy call under that assumption would require **1.94×** vision throughput at the median and **2.01×** at p95. Browser capture, transport and display require additional time. No resolution, timestamps or camera count were changed. No additional GPU job or file was placed on the DGX Spark. Its read-only shared-use check is documented in [the transport report](iteration-85.md).

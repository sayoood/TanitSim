# REFe on Central Boulevard

[Watch the complete front camera](../evidence/REFe-nav-0-7-trt-graph-fast.mp4) · [Trip setup](../evidence/REFe-nav-0-7-trt-graph-fast-options.jpg) · [Destination](../evidence/REFe-nav-0-7-trt-graph-fast.jpg) · [Run log](../evidence/REFe-nav-0-7-trt-graph-fast.json)

## Destination crossing

**The synchronized REFe C1 driver crossed Canal Passage.** It covered 101.088 m from Central Boulevard in 24.6 simulated seconds. The car was moving at 6.964 m/s with a route tracking error of 0.887 m at the crossing. The model has no stop instruction. The simulator ended the trip at the gate. There was no destination stop, contact, emergency clamp or handoff to the simulator pilot. All 246 navigation commands were straight ahead. A full turn under model control remains unproven.

The run used the installed TensorRT FP16 engine with CUDA graph replay, reference physics, default traffic, calibrated optics, 960 × 512 images and Fast capture. The simulator applied each result for six 60 Hz simulation ticks. The 493 state rows span 1,476 integration steps. The saved four-camera dataset contains 988 JPEGs including a final observation after crossing. All three files reopened together. Independent reconstruction in a fresh simulator reproduced the sampled positions within 1.35 × 10⁻¹⁴ m. The 247-frame H.264 evidence film plays every saved front image for 100 ms including the final frame.

**Wall time through save was 66.713 s**, or 0.369 times real time. The discrete median reply was 196 ms and p95 was 206.2 ms. There were no replies within 100 ms. Four exceeded 400 ms including the cold start. Synchronized tests wait for inference. They preserve the observation clock without asserting live capability.

Import [part 1](../evidence/REFe-nav-0-7-trt-graph-fast-1.zip), [part 2](../evidence/REFe-nav-0-7-trt-graph-fast-2.zip) and [part 3](../evidence/REFe-nav-0-7-trt-graph-fast-3.zip) together in Replay. Press **I** to see the engine, controls and route outcome. To reproduce the browser run on the configured PC use `node tools/trip-refe.mjs 0 7 600 --engine=trt-graph --fast --disk` with TANI_PYTHON pointing to the project CUDA interpreter and port 8787 free.

## Live coverage

Live driving consumes the newest reply that is at most 24 ticks old and at most 400 ms from dispatch. The simulator applies full braking while a fresh response is unavailable. Rendering and encoding happen before dispatch, so actual sensor age can exceed 400 ms. Version 0.31 records the 60 Hz applied controls, the source tick, dispatch age and age since camera capture began. A missing source identifies the brake fallback. The per-state prediction is a display snapshot. Use the actions for a reconstruction.

[Replay screenshot](../evidence/applied-trt-graph-live.jpg) · [Live ZIP](../evidence/applied-trt-graph-live.zip) · [Applied controls](../evidence/applied-trt-graph-live.csv) · [State reconstruction](../evidence/applied-trt-graph-proof.json)

| Observation | Before · 0.30 | After · 0.31 |
| --- | ---: | ---: |
| Recorded live ticks tested in browser | 484 | 483 |
| Ticks controlled by REFe | 177 | 176 |
| Fallback brake ticks | 307 | 307 |
| Selected replies | 25 | 24 |
| Median request time | 249.7 ms | 235.0 ms |
| Vehicle travel | 0.315 m | 0.326 m |

Both short samples used a 20 Hz display target. The [first run](../evidence/warm-trt-graph.json) measured control use separately. The [second](../evidence/applied-trt-graph.json) recorded it in each ZIP. With the new implementation, busy camera frames go to workers at JPEG quality 0.92. Dispatched frames still use their original path. This cut the measured time outside inference after dispatch, with no meaningful change in control coverage. These are separate short runs with variable PC load. Do not infer a sustained latency improvement.

In the second sample the four cameras took a median 52.05 ms to capture. The first use of a new result came a median 298.4 ms after capture began. Across all 176 applied model ticks, median dispatch age was 360.8 ms and median sensor age was 414.45 ms. On 121 of those ticks the sensor age exceeded 400 ms. Tick 444 missed the request deadline and the test cancelled the final in-flight request. The controller used fallback on 63.56% of the steps. **Live remains unsuitable for continuous driving in this test.** Use synchronized mode for closed-loop experiments.

## Replay verification

[Manual shadow ZIP](../evidence/applied-trt-graph-shadow.zip) · [Driver input CSV](../evidence/applied-trt-graph-shadow.csv). The keyboard test held the accelerator continuously and made one contact. REFe returned 26 predictions and never controlled the car. Capture ended at tick 487. Its final saved state was tick 486. The ZIP only claims operations through that sample.

`node tools/live-proof.mjs` reconstructed all 162 saved live states and 163 shadow states from their respective controls. The maximum absolute difference in ego x, z, speed or heading was below 5 × 10⁻¹⁸. The reviewer confirmed all 483 live and 486 shadow CSV entries. The loader checks continuous step indices, fallback pedals, source timing and control consistency where the source clip is available. Combined replay checks sources across clip boundaries. The reviewer exercised 161 possible splits and all 150 altered cross-boundary commands were rejected. Standalone continuation files can lack the originating response. Validation checks internal consistency and cannot establish the authenticity of a recording.


## Every route decision compared with native FP32

[Full paired results](../evidence/route-audit-31.json) · [Verification program](../tools/route-audit.py)

The PC replayed every dispatched four-camera packet from the three calibrated recordings. The installed TensorRT graph first reproduced all 246 originally selected paths, scores, proposal indices and controls exactly. The reference then consumed the same camera bytes, ego state and navigation command at each tick. The two paths chose the same proposal, steering sign and coarse pedal action in 246 of 246 comparisons. None of the 246 full output digests or exact control vectors agreed between FP32 and FP16.

| Difference per prediction | Median | p95 | Maximum | Tick of maximum |
| --- | ---: | ---: | ---: | ---: |
| Largest horizontal waypoint difference across 20 steps | 4.47 mm | 11.26 mm | 20.65 mm | 258 |
| Absolute normalized steering difference | 0.000064 | 0.000865 | 0.002708 | 744 |
| Absolute selected score difference | 0.000057 | 0.000942 | 0.003068 | 666 |

The native comparison is open loop on a trajectory generated by the mixed precision driver. A separate native closed loop can diverge as new ego poses alter the images. These are 246 correlated straight-ahead examples. The earlier alternate right-command disagreement still stands. A small score gap alone would be a poor reason to run both engines on every frame. For example, a 0.001 threshold on the two highest FP16 scores would trigger 187 extra evaluations on this route, despite zero index disagreements.


[Installed build check](../evidence/installed-31.json) · [Final frame in Replay](../evidence/installed-route.jpg). The verification started the PC bridge from the installed project, exercised both warm-up options and requested predictions on a single fixed scene. Both modes chose index 17 with identical controls. The test opened the three route parts in order 3, 1, 2, checked the final crossing and opened the live ZIP separately. The 483 exported CSV entries matched the locally reconstructed file byte for byte.


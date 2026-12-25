# TaniWorld · Second engineering report

The simulator now has a detailed center-seat concept vehicle, an operating rear-view display, mixed passenger and delivery traffic, animated walking meshes, new roadside props, vehicle-specific 3D annotations and a native FP32 REFe control path. The most useful tests are the [synchronized REFe recording](../evidence/REFe-reference.zip), [camera replay](../evidence/boxes.jpg) and [sensor timing test](../evidence/mixed-rate.json).

## Driving and contact geometry

The fixed-step integrator advances a virtual rear axle along a circular arc. For steering angle δ, speed v, wheelbase L and time step Δt, let ω = v tan(δ) / L and u = ω Δt / 2. Motion is v Δt sinc(u) along heading h + u with sinc(u) = sin(u) / u and the continuous value 1 at zero. The rendered center sits 1.4 m ahead of the rear axle, so the pure-pursuit lookahead also uses the axle. A numerical test reconstructs the axle through the circle and bounds sideways velocity in the midpoint frame to 10⁻⁸ m/s.

Drive and reverse changes brake to rest first. Acceleration derives from accepted velocity after clamping. For each moving pair, four separating axes test the oriented catalog bounds. The estimated body projection on the road normal uses half the width times |cos Δh| plus half the length times |sin Δh|. This reduces side penetration into the median and parking lanes. Contact feedback is an inelastic stop with a cooldown for repeated reports. There is no swept triangle collision solver or suspension model.

Following speed and a signal stop envelope constrain NPC motion. A vehicle commits to an amber light only with limited stopping distance and sufficient time to clear the line. A second kinematic cap anticipates controller lag. The emergency counter exposes cases that require instantaneous speed correction. The script [traffic.mjs](../tools/traffic.mjs) covered the seven default starts plus dense Central and Market starts for 90 s each, including requested density 75, pace 1.35, gap 0.75 s, 28 walkers and seed 1. Spawn clearance can reduce the actual car count. The [nine runs](../evidence/traffic.json) had zero detected red line crossings, dynamic overlap frames, reported ego contacts or emergency clamps. Peak NPC braking was 7.2 m/s². These tests are limited to the specified trajectories and implemented checks. Cross streets still need active conflicting traffic.

## Camera validation

The metadata provides a 4 × 4 matrix named opticalFromRightUpForward. Apply it to a column vector of right, up, forward and 1 relative to the body center footprint. The result uses the optical convention right, down, forward. Divide x and y by optical depth, multiply by the corresponding focal lengths and add the principal point. The replay overlay clips projected box edges at the near plane and draws labels with distance to the body center. It draws occluded actors too. Hidden-surface visibility needs a future depth or instance buffer.

The [landmark test](../evidence/calibration.json) renders isolated white spheres through the browser sensor and JPEG worker, then calculates brightness-weighted centroids in the decoded files. Independent projection code uses the recorded pose conventions. Eleven sensor configurations include the six-camera preset, four C1 cameras and a rolled custom 1825 × 789 view. Across 55 observations the mean was 0.034 px and maximum was 0.067 px. This validates internal consistency for synthetic pinholes. It cannot certify a physical camera.

A separate [four-second run](../evidence/mixed-rate.json) began at tick 37. Rates of 7, 11, 16 and 3 Hz produced 29, 45, 65 and 13 images, including both endpoints. All 152 images decoded at their configured size and matched the independent schedule origin + ceil(60 i / rate). At every common tick of the co-located 7 and 11 Hz cameras, mean encoded luma was higher at gain 1.5 than 0.5. This verifies monotonic response for those five pairs. An automotive camera requires measured response, lens distortion, exposure time, motion blur, shutter timing, noise and ISP validation.

The [browser test](../evidence/review.json) stored 186 six-camera JPEGs, then checked 60 SHA-256 digests, poses, navigation and actor IDs over ten seeks after fresh import. A raw channel holds the previous frame at intermediate ticks. Its own timestamp and age are visible. The test confirmed a 50 ms hold. Box projection uses that same capture tick. The numerical HUD remains on the playhead. Sensor JPEGs exclude the displayed vehicle and analysis overlays.

## REFe fidelity and control timing

The launcher defaults to the unmodified single C1 checkpoint at 960 × 512 in FP32 with TF32 disabled. The on-disk state contains 643 FP32 tensors. Loading verifies the exact digest, expected command mode and trained yaw scale of ten in slot 4. In the adapter slot 5 stays zero as in the initial adapter. The live steering input convention still needs comparison against real C1 training examples. The earlier FP32 weight source, local implementation, frame definitions, score rule and tracker design are in [report 1](technical-report.md).

**External · sync** holds the simulation until a response. Each prediction controls six 60 Hz simulation steps. A local fixture verifies the first response boundary, including pause and resume. Errors or an 8 s timeout trigger braking. A manual override clears controller state. **External · live** retains the 400 ms wall-time and 24-tick limits. **Manual + shadow** never actuates the model. Incomplete requests are labeled in recorded metadata. The preview launcher explicitly selects reduced-resolution BF16. Its predictions can change. Preview is excluded from numerical equivalence claims.

The [native run](../evidence/refe-reference.json) used four C1 cameras at 71° horizontal FOV. It confirmed the ego remained still in shadow and during the first pending synchronized response. All 100 source ticks had the expected matching timestamp and four images. All 100 sampled midpoint throttle and brake values matched the predictions. Including the final sample there were 404 images. The vehicle covered 32.61 m over 10.00 s of simulation, peaked at 6.69 m/s and reached a maximum sampled lateral displacement of 0.263 m from the initial lane center. No contact registered. Observation-to-response time was 1,195 ms median and 1,230 ms at p95. Wall time through recording save was 131.99 s, a real-time factor of 0.076. The [camera video](../evidence/REFe-reference.mp4) plays simulation time. This test ends before the first intersection. It cannot establish route completion or model quality on other roads.

## Numerical optimization gate

A separate experiment used [PyTorch CUDA graph capture](https://docs.pytorch.org/docs/2.11/notes/cuda.html#cuda-graphs), parallel JPEG decoding and a static positional embedding tied to the exact camera rig. The unmodified eager model served as baseline. The [39 comparison pairs](../evidence/refe-parity.json) comprised 31 previous six-camera sample frames restricted to the first four streams at 92° and eight C1 frames at 71°. Hashes over the full trajectory and score tensors matched for every pair. The resulting plans and controls also matched exactly. Alternating order limited timing bias. The median changed from 1,129.97 to 1,118.17 ms and p95 from 1,182.87 to 1,143.37 ms. The small gain did not justify changing the default engine. These comparisons do not guarantee parity outside the tested samples, hardware and software versions. No TensorRT conversion or quantization was enabled.

## Visual methods and limitations

[Asset provenance and licenses](assets.md) cover the model adaptations and scene sources. The camera inspection identified repeated facades, over-smooth vehicle textures, limited pedestrian diversity, billboard intersections, sparse construction, simplified rural terrain and weak night lighting. The synthetic population still needs cyclists in active conflicts, animated non-ego wheels and more varied maneuvers. Global illumination remains an approximation. The scene is a development environment with no validated claim of photorealism or automotive readiness.
## Performance

Two 60 s warm Chrome trials used a 1280 × 720 Balanced viewport on the local RTX 4060. Both followed the built-in route pilot. The [run log](../evidence/benchmark.json) includes raw timing summaries and clip origins.

| Workload | Display FPS | Simulated / wall time | p95 frame | p99 frame | Longest frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Drive | 59.86 | 0.9998 | 17.8 ms | 18.9 ms | 137.5 ms |
| Drive + 6 × 960 × 512 JPEG at 10 Hz | 58.77 | 1.0000 | 22.8 ms | 25.0 ms | 234.7 ms |

All seven clips matched their own schedules. The harness counted 3,630 unique sensor and tick pairs. It began each new clip immediately with a complete frame set, so timestamps across clip boundaries do not constitute one uniform 10 Hz sequence. The earlier 20 s probe recorded 1,200 files with 12 duplicates at clip joins. These distinctions matter for continuous acquisition.

Estimated queued uncompressed image data peaked at 22.5 MiB. During capture the JavaScript heap was 84 MiB at the start, 340 MiB at the highest in-loop sample and 370 MiB after the last save. Heap sampling excludes total process and graphics memory. Frame stalls and sustained memory behavior remain open issues. This result measures rendering and recording independently of REFe inference.

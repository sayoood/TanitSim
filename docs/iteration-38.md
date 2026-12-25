# Why the car barely moved at Orchard Circle

[Watch both front cameras](../evidence/TaniWorld-REFe-precision.mp4) · [Choose an engine](iteration-37.md) · [Inspect a decision](../evidence/progress-38-reference.jpg)

**Both runs hit the splitter island.** The FP32 planner kept answering during the long stop. Switching to native precision alone did not get this trial through the junction. The two drives had different observation histories. They do not establish which choice caused either collision.

## Open the runs

Select the seven native clips together in Replay. Press **I** and select **Below 0.1 m/s**. The first low-throttle sample is tick 1899. The event lists the start and end times. Scrub to 35.20 s to see a command that would start moving from rest. For the shorter mixed run open its three clips together and choose **FP32 check**. The status identifies the engine on each selected image. Export CSV to inspect the requested controls at their source ticks.

[Native 1](../evidence/REFe-nav-2-11-reference-fast-ticks24-1.zip) · [Native 2](../evidence/REFe-nav-2-11-reference-fast-ticks24-2.zip) · [Native 3](../evidence/REFe-nav-2-11-reference-fast-ticks24-3.zip) · [Native 4](../evidence/REFe-nav-2-11-reference-fast-ticks24-4.zip) · [Native 5](../evidence/REFe-nav-2-11-reference-fast-ticks24-5.zip) · [Native 6](../evidence/REFe-nav-2-11-reference-fast-ticks24-6.zip) · [Native 7](../evidence/REFe-nav-2-11-reference-fast-ticks24-7.zip)

[Review 1](../evidence/REFe-nav-2-11-trt-review-fast-ticks24-1.zip) · [Review 2](../evidence/REFe-nav-2-11-trt-review-fast-ticks24-2.zip) · [Review 3](../evidence/REFe-nav-2-11-trt-review-fast-ticks24-3.zip)

| Recorded in build 0.37 | Native FP32 | FP16 + FP32 review |
| --- | ---: | ---: |
| Simulated seconds | 68.12 | 29.52 |
| Wall seconds through save | 226.88 | 29.88 |
| Right-turn replies | 171 | 74 |
| Images across four cameras | 2,728 | 1,184 |
| Recorded states | 1,363 | 591 |
| Distance traveled | 88.98 m | 89.07 m |
| Remaining route | 112.62 m | 112.49 m |
| Sudden traffic corrections | 14 | 0 |
| Contact tick | 4087 | 1771 |

The camera rate was 10 Hz. The planner had one decision every 24 physics ticks, or 2.5 Hz in simulation time. The native median reply took 1,194 ms and its 95th percentile took 1,216 ms. All 171 replies exceeded 400 ms. [Native drive](../evidence/REFe-nav-2-11-reference-fast-ticks24.json) · [Review drive](../evidence/REFe-nav-2-11-trt-review-fast-ticks24.json) · [Native decisions](../evidence/turn-2-11-24-native37.json) · [Mixed decisions](../evidence/turn-2-11-24-review37.json)

On a per-observation check the review mode agreed with 70 of 74 native proposal choices and exactly two native controls. [See the four differences](iteration-37.md). For both drives the last accepted pose had zero intersecting triangles. At the attempted contact pose two tire tread triangles entered the east nose. [Native geometry](../evidence/turn-mesh-native37.json) · [Mixed geometry](../evidence/turn-mesh-37.json)

## Three clocks

- **Slow motion.** Between ticks 1893 and 3831 the native car traveled 0.166 m in 32.30 s, with 81 replies. Replay groups consecutive samples below 0.1 m/s lasting at least five seconds. This includes deliberate stops.
- **Progress.** The live hint appears after six simulated seconds without another metre of forward route progress. It shows the response count, applied pedal state and time to the existing 45-second cutoff. The longest interval was 35.32 s. The progress clock pauses while the synchronized simulator waits for inference.
- **Playback.** The [71-second film](../evidence/TaniWorld-REFe-precision.mp4) compares recorded frames by simulation time. Speed, route error and the requested throttle label are sampled on decision ticks. Amber bars show route error above 1.8 m. The final image stays visible after each drive ends. The last collision tick lies between camera exposures. Use the actual geometry test for contact.

## Interpreting the pedals

In reference physics a positive normalized throttle must exceed 0.13 / 4.3, roughly 3.02%, to move from rest with no brake. The optional smooth setting has a different resistance law. The diagnostics never increase torque, alter steering, reposition actors or skip time. Values are synthetic vehicle commands.

At 454 samples the applied throttle was positive and too low to move from rest. This included 57 decision ticks. On 55 decision ticks the **new** request met the same condition. At tick 2112, 2.80% throttle had produced the current stationary state. The fresh request was 3.45%. CSV columns starting with `refe_request_` distinguish the new decision from applied throttle and brake. The score gap is exported at full numeric precision so a value just above 0.0001 remains distinguishable from the threshold.

[Native CSV](../evidence/progress-38-reference.csv) · [Mixed CSV](../evidence/progress-38-trt-review.csv) · [Browser check](../evidence/progress-38.json) · [Mixed Replay](../evidence/progress-38-trt-review.jpg) · [Drive status reconstructed from stored commands](../evidence/progress-38-hud.jpg)

The [browser test](../tools/progress-ui.mjs) imports both sessions in reverse part order, checks event jumps and exported columns, then runs the stored native commands through the physics engine to exercise the HUD. For the [film](../tools/review-film.mjs), first run `node tools/turn-audit.mjs 2 11 24 -native37` and repeat with `-review37` to rebuild both temporary front streams. Then run `node tools/review-film.mjs` with FFmpeg on the path.

Independent review reproduced the native slow interval and both impacts. It identified the applied/requested pedal distinction and the score rounding ambiguity. The cumulative judgment remains 80/100 or 72.5 without inherited endurance credit. The automated suite passed 159 checks. The largest observed traffic correction removed 5.58 m/s from vehicle 4006 in a single tick. That abrupt motion remains a traffic defect in these recordings.

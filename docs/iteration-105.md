# Orchard Circle closed-loop review

[Engineering player and traces](roundabout-study.html) · [35.7-second camera comparison](../evidence/Orchard-REFe-105.mp4) · [Run summaries](../evidence/review105.json) · [Decision labels](../evidence/labels105.jsonl) · [Episode index](../evidence/episodes105.json)

**None of the 13 trials reached Mill Road.** These trials cover the third exit from a moving start on the circle. The [business presentation](showcase.html) separately shows the simulator route pilot completing that manoeuvre and an offline comparison of REFe predictions.

## Test design

The route pilot brought the Q4 from zone 2 to tick 1110, 133.65 m short of the goal in zone 12. All experiments started from that same physical state at 6.37 m/s. Every six 60 Hz physics ticks the [browser harness](../tools/drive105.mjs) captured the four calibrated 960 × 512 images. The [local worker](../tools/drive105.py) ran the PC TensorRT graph with the FP32 planner, steering feedback and DDC-aware tracker. The browser applied the response to the next six ticks, or fewer if the episode ended. The images came from the evolving state of that trial. This is a simulator experiment on the staged 0.103.0 road code, using a local process pipe. The standard runs used no route geometry in the model inputs.

The 10 Hz command rate is on the simulation clock. None of the 1,981 model timings was below 100 ms. Timing excludes rendering and local transport. The comparison film is silent, uses the front camera at 10 fps and holds the last observation when a run ends. The clock under each image is the simulation tick. The time at the top counts from handoff.

## Results

Each link opens the complete decision log. The two columns of offsets report peak distance from the planned lane in metres. The 32-second runs ended at the test horizon before the simulator's 45-second no-progress timeout. All four were stationary at the end.

| Controller experiment | Day | Night | Day offset | Night offset |
|---|---|---|---:|---:|
| Standard, earlier houses | [Road edge](../evidence/drive105-stage-day-old.json) | Unmeasured | 2.00 | — |
| Standard, current houses | [Vehicle contact](../evidence/drive105-stage-day-new.json) | [Vehicle contact](../evidence/drive105-stage-night-new.json) | 3.69 | 4.11 |
| Right cue within 20 m | [Road edge](../evidence/drive105-stage-day-new-cue.json) | [Road edge](../evidence/drive105-stage-night-new-cue.json) | 1.99 | 1.97 |
| Route-assisted selection | [Off route](../evidence/drive105-stage-day-new-route.json) | [Off route](../evidence/drive105-stage-night-new-route.json) | 6.40 | 6.49 |
| Predicted heading blend | [Vehicle contact](../evidence/drive105-stage-day-new-heading.json) | [Off route](../evidence/drive105-stage-night-new-heading.json) | 5.83 | 6.43 |
| Route supplies steering | [Stopped](../evidence/drive105-stage-day-new-lateral.json) | [Stopped](../evidence/drive105-stage-night-new-lateral.json) | 0.20 | 0.20 |
| Route steering and right cue within 12 m | [Stopped](../evidence/drive105-stage-day-new-branch.json) | [Stopped](../evidence/drive105-stage-night-new-branch.json) | 0.20 | 0.20 |

Both standard current-scene drives contacted vehicle 4003, after 7.65 and 7.55 seconds respectively. The 20 m cue switched to right between 20 and 3 metres before the nominal exit. Both drives hit the road edge shortly afterwards. The daytime pair had identical image hashes up to the first changed cue. At night the right camera already differed on the first frame between the standard and 20 m runs. This prevents attributing every difference to the cue alone. The field `matching` in the summary counts first-frame camera hashes that match the separate [static comparison](iteration-103.md).

The [route selector](../tools/choice105.py) measures cross-track distance over each of the 64 model proposals against a [local lane path](../src/route-polyline.js). It preserves the model trajectories and adds a route penalty to selection, changing 158 of 168 choices during the day and 125 of 139 at night. Both runs left the route. A different [heading test](../tools/heading105.mjs) blended a curvature estimate from predicted yaw with the production steering request. It also failed. All interventions are test-only.

## Separating steering and speed

With route steering and REFe throttle and brake, the daytime trial had 248 consecutive stationary decisions with no throttle. The [oncoming car](../evidence/hold105-1470-CAM_F0.jpg) had passed by [tick 1830](../evidence/hold105-1830-CAM_F0.jpg), and the [later view](../evidence/hold105-2790-CAM_F0.jpg) still showed a clear forward lane. The short forward difference used for speed was negative even when the four-second prediction showed forward progress.

The [offline cue test](../evidence/held105.json) used 12 stationary samples per lighting condition. Left produced throttle above the simulated rolling-loss threshold in 0 of 12 for each condition. Right did so in 5 of 12 by day and 11 of 12 by night. The separate continuous 12 m cue experiment moved about four metres farther. During 222 of the 225 stationary daytime decisions the model forecast more than five metres of progress at four seconds. This is a test case for temporal tracking. A delayed departure can also be intentional, so these results do not justify adding automatic throttle to the live controller.

## Reproducible data

The [verifier](../tools/review105.mjs) checked 7,924 camera JPEGs against the bytes read by the model, validated the engine and checkpoint, recomputed controls from recorded trajectories, then replayed every physics tick and checked the pose, route deviation, contact count and outcome. The [control tests](../tests/exit105.test.mjs) cover an additional steering isolation check with pilot speed and the heading blend. The [labels script](../tools/labels105.mjs) indexes the local diagnostic ZIP archives by episode, tick, camera name and hash. These archives have their own manifest and are intended for this review harness.

* Strategic fields identify the origin, goal, instruction and remaining distance.
* Tactical fields identify the requested and selected candidate, route offset, source of steering and model scores.
* Operational fields contain ego dynamics and the original and applied controls.
* Future labels use the achieved rear-axle pose in the initial forward-left frame at 200 ms intervals. Missing samples are null with a validity mask. The four-second windows comprise 183 with contact, 120 with route departure, 1,522 fully observed windows without either event, and 156 truncated by the test horizon. Windows overlap. The counts are not independent incidents.

Keep the entire group together for data splitting because most tests share the same approach and initial frames. The model's own actions and achieved poses are failure evidence, not expert targets. The diagnostic wrappers and all model data remained local. No training job or upload was started.

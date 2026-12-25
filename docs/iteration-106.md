# Orchard Circle assisted driving review

[Explore the three throttle strategies](restart-study.html) · [Watch both continuous runs](../evidence/Orchard-Assisted-106.mp4) · [Results](../evidence/review106-continuous.json) · [Previous 13 trials](roundabout-study.html) · [Business presentation](showcase.html)

**The Q4 crossed the Mill Road destination in daylight and at night with route steering and added throttle.** Both runs had zero simulator contacts. This experiment isolates the vehicle's response at low speed. The route supplied all steering, and the test controller increased throttle on 58 of 720 decisions. The result does not establish that REFe can take this exit independently. The business presentation remains separate from this engineering test.

## Uninterrupted runs

| Measurement | [Daylight](../evidence/drive106-stage-day-new-branch-continuous.json) | [Night](../evidence/drive106-stage-night-new-branch-continuous.json) |
|---|---:|---:|
| Time from handoff to gate | 36.75 s | 35.18 s |
| Distance driven | 133.71 m | 133.65 m |
| Peak deviation from route | 0.201 m | 0.203 m |
| Speed at crossing | 18.25 km/h | 17.89 km/h |
| Throttle adjustments | 28 of 368 | 30 of 352 |
| First through last adjustment, physics ticks | 1824 to 1986 | 1716 to 1890 |
| Median model time | 183.83 ms | 171.77 ms |
| 95th percentile model time | 270.80 ms | 180.60 ms |
| Decisions under 100 ms | 0 | 0 |

The [test harness](../tools/drive105.mjs) starts the Q4 from zone 2 using the route pilot. At tick 1110, already on the circle, the pilot hands over at 6.37 m/s. Mill Road in zone 12 is 133.65 m ahead along the plan. As in the previous 12 m cue experiment, the system sends a right exit command from 12 to 3 m before the nominal third exit. Route geometry drives steering outside the model. The REFe C1 planner receives camera images, ego dynamics and a discrete command. It determines braking and base throttle. The [destination test](../src/route-track.js) requires crossing the specified gate in the correct direction while moving. This is a drive-through test.

Four calibrated 960 × 512 images enter the local RTX 4060 TensorRT graph with a mixed precision vision backbone and FP32 planning head every six physics ticks. The simulation waits for each model response. Ten decisions per simulated second describe the playback cadence. Model times exclude browser rendering and transport. Concurrent CPU tasks ran during these tests, so use the [separate benchmark](iteration-103.md) for engine comparisons. The 100 ms and exact FP32 equivalence goals remain open.

## Why the Q4 moved again

In the [earlier tests](iteration-105.md), the short displacement estimate could vanish even when the predicted path moved several metres by four seconds. The [preview experiment](../tools/preview106.mjs) looks for 12 consecutive supported forecasts at low speed. It estimates forward speed from the displacement between 1.0 and 1.8 seconds and caps its throttle request at 0.18. Braking stays under REFe control. The experiment has no independent obstacle or signal detector. It can turn an intentional wait into movement.

The [historical check](../evidence/history106.json) tested 3,474 fixed observations across 11 archived runs. The preview rule increased the raw throttle request on 1,862 observations, including 132 of 174 stationary red-light observations. In those 132 observations raw throttle was already positive. The earlier camera safeguard had held it at zero. Running preview after that safeguard preserved zero throttle on all 132. This compares commands at recorded states. It cannot establish the resulting trajectory or safety. Only 52 observations had an eligible lead vehicle and none had one within eight metres. Close queues need a separate evaluation.

## One short start request

The [narrower diagnostic](../tools/restart106.mjs) requires 12 consecutive stationary decisions with little or no torque, no braking, no active camera hold and a nonpositive predicted displacement at one second. It then permits a single 100 ms request. It cannot issue another until the car exceeds 1 m/s. It made no changes on the 3,474 historical observations. On the two stalled route-steering records from iteration 105, it would act at ticks 1788 and 1758.

In the [new closed-loop trials](../evidence/review106-restart.json) the intervention happened once in each drive. Neither reached the destination. The [daytime Q4](../evidence/drive106-stage-day-new-branch-restart.json) received its request at tick 1758, travelled 0.129 m after the request and timed out 108.26 m short. The [nighttime Q4](../evidence/drive106-stage-night-new-branch-restart.json) received its request at tick 1830. It travelled another 0.963 m and was stationary 108.66 m short at the 65 s test horizon, before the no-progress timeout. Neither trial recorded contact. A single request did not solve the stall. Neither experimental controller is enabled for live use.

## Repeatability

A [first run pair](../evidence/review106.json) ended after 35 seconds while driving. The [extension](../evidence/review106-full.json) replayed every recorded control from the handoff, checked the state at every physics step, reconstructed the preview history and ran fresh model calls from tick 3210 with a restarted renderer. Both crossed the gate. The film uses the separate uninterrupted runs in the table.

The [paired comparison](../evidence/compare106.json) found identical camera input hashes, predicted trajectories and subsequent simulated states at all 352 nighttime decisions. In daylight the first differing input was CAM_B0 at tick 1116, before the restart boundary. The other three JPEGs, ego packet and command still matched. The decoded rear images differed by one RGB code value on 19 of 491,520 pixels, all in one 8 × 8 region. Both selected candidate 51. The maximum separation of the two predicted paths was 0.61 mm, with a 0.0000134 difference in brake request. The first different candidate was selected at tick 1200. The destination times differed by 88 physics ticks, or 1.47 seconds. The origin of the pixel difference is unresolved. The experiment demonstrates repeatable control replay and a limit to fresh-render repeatability.

### Where camera variation begins

Two further experiments replayed exactly the same controls through the first six decisions, at both times of day. The harness compared the ego packet at every capture. Each experiment used three new Chrome sessions. The [batched test](../tools/pixels106.mjs) saved all four JPEG hashes and read back the final rear framebuffer. The rear byte arrays matched at all 12 poses. Four of 48 camera and pose groups had differing JPEG hashes, all in CAM_L0 at ticks 1128 and 1134. No left framebuffer was retained in that test.

The [serial diagnostic](../tools/serial106.mjs) read back every camera framebuffer. Of 48 groups, 47 matched in all three sessions. In CAM_R0 at night at tick 1110, only three channel values in the RGBA buffer changed, each by one level. The corresponding JPEGs differed at 39 decoded RGB pixels by at most two levels. This locates at least one source of variation before compression. It does not identify a specific shader or explain the earlier rear mismatch. The small test does not establish that one capture method is more stable. For controlled model comparisons use the same archived camera bytes, then evaluate closed-loop behaviour separately.

[Frame comparison](../evidence/framecheck106.json) · [Batched readings](../evidence/pixels106-stage.zip) · [All four serial framebuffers](../evidence/serial106-stage.zip) · [Hash and pixel checks](../tools/framecheck106.py)

## Evidence and data

The [verifier](../tools/review105.mjs) checked 2,880 JPEGs in the uninterrupted archives against the bytes read by the model. It checked the engine and checkpoint, recomputed controls, and replayed the physics and terminal results. The [39.3 s film](../evidence/Orchard-Assisted-106.mp4) uses only front images from these [day](../evidence/drive106-stage-day-new-branch-continuous.zip) and [night](../evidence/drive106-stage-night-new-branch-continuous.zip) archives. It is silent, runs at 10 fps and holds the last observation when each drive ends. The end panel displays the final state after the last control step. The [movie audit](../tools/audit106.mjs) checks the frame count and compares logged outcomes and interventions to the source records.

The [episode index](../evidence/episodes106.json) and [720 decision labels](../evidence/labels106.jsonl) distinguish strategic destination and command, tactical selection and steering source, and operational raw and applied controls. Future rear-axle targets have 20 entries at 200 ms intervals. Of 720 windows, 640 contain all four seconds and 80 have a truncated horizon and validity mask. The route, controller and handoff are shared across these experiments. Keep the runs together for dataset splits and treat their actions as assisted evidence. The [label exporter](../tools/labels105.mjs) also reproduced the original 1,981 labels and episode index byte for byte.

## Reproduction

Use the configured local REFe Python environment in TANI_PYTHON, the matching RTX 4060 engine, Chrome and FFmpeg. Each capture replaces its named test artifacts. Use a separate working copy to retain the supplied evidence.

1. Run `node tools/drive105.mjs --disk --continuous-106` and `node tools/review105.mjs --continuous-106` for the continuous film runs. For the shorter test and extension, substitute `--temporal` and then `--resume-106` for both commands. For the single request test use `--restart-106`.
2. Run `node tools/labels105.mjs --continuous-106`, `node tools/film106.mjs`, `python tools/compare106.py` and `node tools/history106.mjs`. The latter reads archives from iterations 54, 57, 58 and 59.
3. For the camera diagnostic run `node tools/pixels106.mjs --disk --sessions 3`, then `node tools/serial106.mjs --disk --sessions 3` and `python tools/framecheck106.py`.
4. Run `node tools/audit106.mjs` and decode the entire video with `ffmpeg -v error -xerror -i evidence/Orchard-Assisted-106.mp4 -f null -`.

The [interactive comparison](restart-study.html) uses the [logged speed traces](restart-data.js) from six captures with the same handoff under the three control policies. Its [browser test](../tools/viewer106.mjs) checks the source logs, command readouts, timeline, jump buttons, keyboard controls and playback. The installed player passed [16 seek checks and four playback checks](../evidence/viewer106-installed.json) across [desktop](../evidence/viewer106-installed-1440.jpg) and [phone-width](../evidence/viewer106-installed-390.jpg) views.

The installed project passed all 412 JavaScript tests and the parking, valley, signal, replay and two-worker Gymnasium checks. The [installed comparison player](../evidence/viewer105-installed.json) passed 26 trace checks across two viewport widths. The business video and simulator default controls are unchanged.

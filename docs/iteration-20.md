# TaniWorld 0.20 · Manual driving with native REFe under observation

[Watch both replay passes](../evidence/REFe-shadow.mp4) · [Open the drive](../evidence/REFe-shadow.zip) · [Inspect all three commands](../evidence/REFe-shadow.commands.json) · [Read the 60 Hz driver input](../evidence/REFe-shadow-controls.csv) · [Read the measurements](../evidence/REFe-shadow-metrics.csv)

The driver controlled the simulated car throughout. The smaller standalone REFe P5C C1 planner on the same RTX 4060 observed four calibrated 960 × 512 images at each dispatched tick, with navigation and ego dynamics. The browser recorded all scheduled images, including those it could not send while inference was busy. The strongest evidence of isolation is that replaying the recorded keyboard events through the physics engine reconstructed the drive without using any model output.

## Inspect the evidence

Open **Start TaniWorld.cmd** in the project directory. In Replay, import the drive ZIP, press **I** and select **Review shadow timing**. Choose a response, then alternate between **Image** and **Reply**. Compare the steering, gas and brake rows. The number beside Reply is the physics tick at which the callback could act on the result. The image is associated with its original pose. A retrospective proposal stays attached to its own capture tick. A reply landing between two recorded states selects the first state at or after delivery. The display gives the actual input at the intervening physics tick where available and interpolates the odometer reading to estimate travel.

For the other view, import the ZIP and its matching .commands.json file together. This reconstructs how proposed paths change with different navigation instructions. The white dashed line shows the path actually taken. All 163 recorded prompts in this drive were straight. Left and right predictions are offline alternatives on the same observations. Future observations still reflect the original driver.

## Live experiment

Windows Chrome used hardware WebGL 2 with ANGLE D3D11, Balanced quality and a 1280 × 720 cabin canvas on Central Boulevard. Rain was 0.72, cloud cover 0.69, fog 0.135 and time 15:00. Playwright sent trusted W and S key events through Chrome for two cycles of acceleration, coasting and braking. There were no steering events and no hardware wheel in this experiment. Each test included a warm-up response with the car at rest. The clock below starts at the recording request and ends before draining the final clip.

| Quantity | [Synchronous encoding](../evidence/REFe-shadow-baseline.json) | [Worker, full display](../evidence/REFe-shadow.json) | [Worker, 20 Hz target](../evidence/REFe-shadow-cap20.json) |
| --- | ---: | ---: | ---: |
| Wall seconds | 16.458 | 16.281 | 16.245 |
| Simulation / wall | 0.9894 | 0.9981 | 0.9983 |
| Render updates per wall second | 11.24 | 45.88 | 19.95 |
| p95 interval, ms | 146.8 | 43.3 | 74.0 |
| Longest interval, ms | 277.1 | 104.2 | 136.7 |
| Peak main JS heap, MiB | 350.8 | 277.7 | 313.9 |
| JPEGs saved | 652 | 652 | 652 |
| Received / busy / still pending | 9 / 153 / 1 | 6 / 156 / 1 | 9 / 153 / 1 |
| Median round trip, ms | 1,721.4 | 2,273.0 | 1,694.7 |
| Responses within 400 ms | 0 | 0 | 0 |
| 60 Hz commands through final state | 975 | 975 | 972 |
| Distance, m | 100.735 | 99.898 | 99.745 |

The baseline encodes all four views synchronously to data URLs. The default keeps the same synchronous encoding for every dispatched image. When the planner is busy the recorder transfers snapshots to workers for JPEG encoding at requested quality 0.92. All three profiles retain the same 60 Hz physics clock and 10 Hz camera schedule. The full display is the default. **Settings → Shadow display** optionally targets 30, 20 or 10 Hz while continuing to redraw after sensor acquisitions. The 20 Hz target recovered three responses at a cost in visual fluidity. The interval distribution was uneven, with 151 of 324 measured intervals longer than 60 ms.

Wall latency starts when the controller dispatches a prepared observation and ends on receipt in the browser. Sensor rendering and encoding precede this interval. An unfinished final request is canceled on leaving the mode. The higher display rate coincided with fewer completed plans. These measurements count rendered updates in headless Chrome. Physical display scanout and GPU time per task were not instrumented. These are individual runs, with no error bars. Real key delivery differed by a few ticks. Only the first 116 JPEGs through tick 168 were paired in the baseline comparison. The first 212 through tick 312 matched between the worker runs. Their first brake presses occurred at ticks 314 and 313. These tests do not establish a model speedup.

[Baseline archive](../evidence/REFe-shadow-baseline.zip) · [Full display trace](../evidence/REFe-shadow-clock.json) · [20 Hz trace](../evidence/REFe-shadow-cap20-clock.json) · [20 Hz archive](../evidence/REFe-shadow-cap20.zip)


## Reconstructing the drive

Each manual command is attached to the physics step that used it. The recorder saves up to three new commands at each state and verifies continuity across multipart cuts. It records steering, throttle, brake, reverse, indicator and selected input profile. Keyboard overrides remain possible in the gamepad and wheel profiles. Invalid values, missing recent commands, delivery earlier than the source tick, inconsistent duplicate arrival fields and contradictory request states are rejected on import. The final state is sampled on the recording clock, so a final partial interval can be absent. The baseline trace ends at tick 977 with states through 975. The limited display trace ends at 973 with states through 972.

All eight key transitions in each trial independently regenerated the driver requests. In the full-display test, 975 requests reproduced 326 ego states and the matching traffic and pedestrian states. The maximum absolute scalar error across the 34,230 checked poses was below 10⁻¹². At four of six image timestamps, either model pedal value differed from the vehicle's recorded value by over 0.2. Only one of those involved opposing pedals. No shadow proposal was applied. This checks isolation under the recorded event sequence. The driver inputs are scripted and do not represent a human performance benchmark.

The [replay check](../evidence/REFe-shadow-player.json) verified the exported CSV byte for byte, jumped through all reply intervals and checked the two replay passes at 326 states each. At two of the reply jumps an unrelated trajectory would have been visible in the previous implementation. The inspector now hides those proposals. The camera and inspection panels were checked at 1280, 1440 and 1700 pixels. The [film](../evidence/REFe-shadow.mp4) is 652 frames at 20 Hz and uses the original image timing. An image is held for two state samples.

## FP32 comparison on every recorded input

The private Hugging Face model used here is **Sayood/tanitad-refe-p5c**, file **p5c/c1/model_final.pt**. This standalone road planner accepts four views. A six-camera recording preset is available for other work. The native launcher forces reference FP32 with TF32 disabled. The preview launcher is separate, changes resolution and precision, and does not qualify as a parity-preserving optimization.

Each camera set was evaluated with left, straight and right instructions in two ways. The reference path decodes all four JPEGs and runs the full network independently for each command. The alternative decodes once and retains the image backbone result for the three decoder invocations. It checks the input tensor identity, shape, dtype, device and strides. It discards the cache before the next image. The benchmark alternates which method runs first and synchronizes the GPU. It hashes the raw trajectory and score tensors, then compares the selected plan, its score, all 20 waypoints and all three controls. Timing metadata is excluded from output equality.

| Local RTX 4060, PyTorch 2.11.0+cu128 | Independent | Shared image features |
| --- | ---: | ---: |
| Backbone calls per triple | 3 | 1 |
| Median time per triple | 3,534.253 ms | 1,207.763 ms |
| p95 time per triple | 3,568.199 ms | 1,224.502 ms |

**489 of 489 raw-output digests and 489 of 489 selected plans and controls matched.** The ratio of median times was **2.926×**. The six returned live plans and controls also matched the corresponding offline predictions exactly, excluding runtime. The live bridge stored only selected outputs. No direct comparison of live raw tensors is possible. The offline result applies to this recorded set, device, model and software. It does not demonstrate universal zero loss or accelerate single-command live driving. No quantization or TensorRT conversion is active. The earlier [CUDA graph trial](iteration-02.md) improved the median by only about one percent.

The median maximum separation of the three predicted endpoints was 0.127 m after one second and 1.554 m after four. The largest four-second spread was 4.767 m at tick 750. These are differences between commands on a straight drive. They do not measure whether the predicted maneuvers succeed.

An independent reviewer confirmed each available digest pair, the ZIP association and all six selected live outputs. A separate CPU calculation reproduced the control law on 489 offline plans and 15 live proposals across the worker runs. The reviewer found that a changed proof digest or throttle could be silently imported. The revised reader checks counts, timestamps, digest correspondence, tracker controls and matching recorded reference plans. [The archive audit](../evidence/comparison-audit.json) exercises all three shipped comparisons, including both earlier roundabout recordings. Consistency checks cannot authenticate a file or recover discarded raw tensors. Preserve the original evidence when testing new variants.


## Installation and reproduction

Open **Start TaniWorld.cmd** in the project folder. Use Node.js and a hardware-accelerated WebGL 2 browser. The served directory allowlist is separate from the offline report and recordings. This computer has the private 1,288,515,000-byte model installed under `%USERPROFILE%\.cache\taniworld\p5c\c1\model_final.pt`. The bridge checks its SHA-256 against the expected checkpoint before loading. An explicit `TANI_REFE_WEIGHTS` takes precedence over a project-local model or the cache. Use **Start REFe.cmd** to start the reference bridge, choose **C1 · Calibrated**, then **Manual + shadow** or **External · sync**. Keep the 400 ms live gate for testing actual response feasibility.

The commands below assume a working copy of the project, Chrome, Node.js 24, the installed dependencies from `npm ci --ignore-scripts`, FFmpeg including ffprobe and a CUDA Python environment as specified in the [operating guide](../README.md). Set `TANI_PYTHON` to that interpreter and run the Python commands in the same environment. Keep port 8787 free for the test tools. Preserve the delivered archives before repeating live recordings because they use fixed output filenames. Run the evidence generators in a separate working copy.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the automated suite |
| `node tools/shadow.mjs --inspect` | Validate the saved full-display drive and regenerate CSVs |
| `node tools/check-comparisons.mjs` | Validate the three shipped comparisons and test invalid edits |
| `node tools/install-check.mjs` | Start a temporary local server, test the native model and check isolation |
| `node tools/shadow.mjs --sync-encode` | Capture the synchronous baseline |
| `node tools/shadow.mjs` | Capture a new worker run at full display rate |
| `node tools/shadow.mjs --cap=20` | Capture the same test protocol with a 20 Hz display target |
| `python -B tools/commands.py evidence/REFe-shadow.zip --checks 163` | Evaluate all three commands and independently repeat every triple in the supplied clip |
| `node tools/shadow-player.mjs --movie` | Exercise both browser replay passes and record the interface |
| `node tools/reel.mjs` | Assemble the 19-chapter, 89-second [review film](../evidence/TaniWorld-review.mp4) from existing videos |
| `node tools/report-check.mjs` | Check report links, responsive layouts and video playback |

The [shot list](../evidence/review-shots.json) identifies the source film and offset of every chapter. The videos use simulation or replay time. The performance tables measure separate wall-clock trials.


## Limits and acceptance

All 111 automated tests passed, including concurrent JPEG retry and rejection of an incomplete clip. The independent cumulative score remains **80/100**. The short shadow trials alone receive **72.5/100** without prior endurance credit. In particular, no measured live FP32 response was fast enough for the 400 ms limit. The earlier calibrated model also attempted a [curb crossing at Orchard Circle](iteration-12.md). A recorded trajectory or a zero-contact trial does not qualify this planner for a real car.

Six-camera endurance evidence from the [earlier dry run](iteration-06.md) covers 180 seconds. A new 210-second stress trial added wet nighttime cabin rendering, all six optical cameras and front depth and actor IDs. The first attempt stopped recording at tick 11,763, before the requested end. The toast still described the built-in route follower and did not reveal the reason. The diagnostic runner now reports the controller stop reason, backlog, clip count and recent frame history if a session exits early. Storage errors now distinguish a quota error from other write failures. These details matter because recording in this browser is bounded by an encoder queue, per-clip budgets and local storage.


[Two early stops](../evidence/wet-stress-failures.json) were observed in the isolated Chrome context. The repeat reached tick 11,907 and stopped during part 26. The recorder had processed 3,930 states and estimated 1,710,613,492 bytes. A file read failed with 1.875 MiB still queued and no pending saves. The observed queue peak was 28.125 MiB, well under the 128 MiB backlog limit. This points to a browser file read. The diagnostic did not establish its underlying cause. These are failed trials and their scheduled samples cannot be counted as saved. In normal use, if a later part cannot be saved, earlier complete ZIPs can still be opened from **Individual clips**.

The revised JPEG worker retains the source bitmap until its bytes have been read. On a browser NotReadableError it allows one retry after 16 ms using a fresh canvas and the original bitmap. It releases the bitmap on every path. A second failure records the camera file and stage and stops the affected part. A unit test and the independent review each exercised three overlapping frames with injected failures. The middle image stayed intact, the first recovered its exact bytes after a retry and the third failed twice. A second test rejects an incomplete archive.

For the stress trial use `node tools/continuous.mjs 210 8 --cabin --rain --lens --maps=1 --disk`. The disk option opens a fresh, temporary Chrome profile with disk storage, without touching an existing browser profile. Omit it to use the isolated context. This changes browser storage conditions. Capture results on one profile cannot guarantee the other will run to completion. The test reads the individual numbered clips back, validates scheduling and releases the temporary run.


## Completed wet-night recording

The [disk-backed run](../evidence/continuous-cabin-maps1-rain-optics-zone8-210.json) used a fresh temporary profile in headless Chrome 158. The route pilot drove from Palm Promenade, with rain at 0.71, time 20.3 h, Balanced quality and a 1280 × 720 cabin display. Six independently metered 960 × 512 optical cameras ran at 10 Hz. CAM_F0 included depth and visible actor IDs. This run used no REFe inference.

| Measurement | Result |
| --- | ---: |
| Wall interval / simulated interval | 210.003 s / 209.467 s |
| Physics steps / real-time factor | 12,568 / 0.99745× |
| Recorded JPEGs / scheduled | 12,570 / 12,570 |
| Pairs of depth and actor maps | 2,095 |
| Multipart archives / bytes | 28 / 1,815,779,047 |
| Recorded camera or state timing errors | 0 |
| Contacts / traffic guard interventions | 0 / 0 |
| Render updates per wall second | 43.93 |
| Median / p95 / p99 intervals | 15.9 / 55.7 / 74.5 ms |
| Worst interval / count above 50 ms | 414.4 ms / 883 |
| Sampled peak main JS heap / active queue estimate | 252 / 33.75 MiB |
| Final flush after measured interval | 33.9 ms |

The 28 clips were read back locally before the temporary profile closed. Their tick ranges are consecutive. The log preserves the measurements and per-clip ranges. The 1.82 GB temporary recording was released. The simulation includes the first image set, giving 2,095 sample times. Rendering, automated tests, file checks and a second short browser launch overlapped during portions of this trial. It illustrates operation under load and has no isolated baseline. The heap measurement omits workers, GPU memory and broader process memory. The worst frame shows why average throughput is insufficient to claim hard real-time behavior.

No JPEG job required a successful retry in this run. The profile and worker code both changed. The evidence supports recommending an ordinary disk-backed Chrome profile for larger drives. It cannot establish that the isolated-context read error is fixed. The original, smaller [rain recording](../evidence/TaniWorld-rain.zip) remains available for interactive playback.


## Final installation check

A fresh Chrome session loaded the installed project on G in 23.45 s. Pressing W and stepping 60 physics ticks produced 4.164 m/s. [See the installed build](../evidence/TaniWorld-installed.jpg). A separate launch used the G project with the privately cached C1 weights, verified that a shadow reply left speed at zero, then ran **External · sync** for 30 ticks. It recorded five reference FP32 proposals, 24 images including the last capture, no contacts and no browser errors. Final speed was 0.337 m/s. Direct requests for credentials, model, reports, Python source and a saved recording returned HTTP 404. This is a startup and integration check only.

The independent reviewer checked all 28 clip summaries, 27 joins, 211 trace points and per-clip sample counts in the long trial. The measurement covered 4,190 recorded states with the last one at tick 12,693, one tick before the simulation stopped. Six intervals exceeded 200 ms. The animation loop bounds catch-up to 200 ms at a time. Overall simulation time fell 536 ms behind wall time. The current build earns **80/100** under the engineering rubric when this trial and the separate native tests are combined. See [the review history](review.md) for the limitations.


The final browser import opened the delivered shadow ZIP together with its offline comparison in the installed G build. [At tick 750](../evidence/TaniWorld-installed-replay.jpg), all three paths rendered, with a 4.77 m spread at four seconds. The browser reported no errors. The local HTML guide resolved all 102 tested references and played the three primary clips. FFprobe read 37 video streams with a combined duration of 1,056.9 seconds. This includes repeated viewpoints and analysis passes. The overview and shadow films also passed a full FFmpeg decode.


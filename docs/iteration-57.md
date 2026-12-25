# Market signal tests with REFe C1

[Stop and restart comparison](../evidence/TaniWorld-assist57-signal.mp4) · [Right turn comparison](../evidence/TaniWorld-assist57-turn.mp4) · [Stop trace](../evidence/assist57-signal.json) · [Turn trace](../evidence/assist57-turn.json) · [All seven quick-fix comparisons](iteration-54.md)

**Camera brake is optional and off by default.** The controller in this experiment uses the calibrated front JPEG, vehicle dimensions and ego speed to add braking. REFe still selects every path and steering command. No obstacle, traffic signal phase, stop-line position or route geometry comes from the simulator to the brake. This is a separate assistance experiment with the existing C1 checkpoint. Only the runs labelled REFe alone test the model's own signal behaviour.

## Try it in Navigator

1. Reload TaniWorld, start the local REFe bridge and choose **Cameras & drone → C1 · Calibrated**. The project still starts with the Q4 exterior and A6 interior. The tests use the A6 e-tron body to keep the prior Market setup.
2. Select **Simulation settings → REFe control → Short horizon + DDC** and **Weather & time → Main signals → Near + far side**.
3. Pick **Navigator → REFe · synchronized**, **10 Hz**, **FP16 + CUDA graph** and **Camera brake → Red lights · experimental**. Select recording before launch. The brake history starts at tick zero. Starting a recording later would lose part of that history.
4. Use **M** for manual takeover if the signal cannot be reacquired. A lost pair can result in an indefinite hold. Taking over ends the recorded trip. Open all the numbered ZIP files together to inspect the recorded camera, lamp colour estimate and pedal changes in Replay.

[Navigator settings](../evidence/Assist57-sportback-pane-side-boulevard-serial57-6-0-trt-graph-fast-ticks6-options.jpg)

## Closed drives

| Test | REFe alone | REFe with camera brake | Full result |
|---|---|---|---|
| Market Crossing to Central Boulevard, 6 → 0 | Crossed on red at 14.70 s. Ended off route at 23.78 s. Peak error 6.42 m. | Stopped 3.55 m before the line. Held below 0.1 m/s on red for 1.05 s. Crossed on green at 22.02 s. Peak error 4.24 m. | Both failed. The assisted car did not clear the junction by 35 s. |
| Market right turn, 9 → 8 | Crossed on red at 9.30 s and hit another vehicle at 10.97 s. | Stopped 3.57 m before the line. Held below 0.1 m/s on red for 5.52 s. Crossed on green at 20.10 s. Hit the Promenade curb at 35.43 s. | Both failed. Neither took the east exit. |

**The two assisted runs passed the signal checks. No full drive passed.** Of 705 assisted responses the brake changed 36 of 350 straight and 87 of 355 turn pedal commands. All steering values matched the logged REFe controller. None of the four completed drives requested full braking or caused an emergency traffic clamp.

The right command was present on all 355 assisted turn predictions. The brake released at tick 972. The curb contact was 19.23 seconds later at an approach speed of 0.876 m/s. At the attempted contact pose the [rear-right tire profile](../evidence/signal57-contact.json) extended 0.202 m beyond the 7.5 m road half-width. The simulator still scores this road using the body bounding rectangle. The tire check independently corroborates the overlap at the rejected pose. It does not locate the first instant of tire contact.

### What can be attributed to braking

The same build, configuration, weather, rig, checkpoint and engine were used in each pair. The first different JPEG among the four cameras and the first different planned path both occurred at tick 12 on the straight and tick 24 on the turn. The first brake interventions came at ticks 756 and 450 respectively. This variation between launches prevents attributing the entire difference in driving behaviour to the brake.

A [matched-input check](../evidence/shadow57-signal-turn.json) replayed the unassisted front images, speed and commands in order. It stopped applying the brake algorithm at the first changed command because all later recorded images belong to the unassisted path.

| Original input | Distance before line | Raw REFe | Camera brake | Steering |
|---|---:|---|---|---|
| Straight at tick 768 | 9.18 m | 0.86% brake | 27.41% brake | Identical |
| Right turn at tick 438 | 15.58 m | 21.17% throttle | 0% throttle and 26.18% brake | Identical |

An [independent browser decode](../evidence/recheck57-signal-turn.json) reproduced lamp positions, colour and estimated line range exactly on all 705 assisted planner frames. The 219 straight and 235 turning pairs that were observed agreed with the signal clock. The other frames had no paired detection.

### Timing on the RTX 4060

| Drive log | Replies | Adapter median / p95 | Browser response median / p95 | Simulated seconds per wall second |
|---|---:|---:|---:|---:|
| [Straight alone](../evidence/REFe-nav-sportback-pane-side-boulevard-serial57-6-0-trt-graph-fast-ticks6.json) | 238 | 178.1 / 183.9 ms | 188.8 / 200.2 ms | 0.387 |
| [Straight with brake](../evidence/Assist57-sportback-pane-side-boulevard-serial57-6-0-trt-graph-fast-ticks6.json) | 350 | 177.4 / 182.7 ms | 188.1 / 196.0 ms | 0.394 |
| [Turn alone](../evidence/REFe-nav-sportback-pane-side-boulevard-serial57-9-8-trt-graph-fast-ticks6.json) | 110 | 177.4 / 184.6 ms | 188.2 / 199.2 ms | 0.382 |
| [Turn with brake](../evidence/Assist57-sportback-pane-side-boulevard-serial57-9-8-trt-graph-fast-ticks6.json) | 355 | 178.1 / 188.2 ms | 188.8 / 207.1 ms | 0.387 |

The RTX 4060 ran TensorRT FP16 vision with CUDA graph replay and an FP32 planner. The adapter time includes preprocessing. The browser response timer includes the bridge round trip and waits for the optional detector. Rendering, exposure and storage also affect wall time. The videos use simulation time with four 960 × 512 images per planner step and six 60 Hz dynamics ticks per step. No response out of 1,053 reached the 100 ms goal. The checkpoint remains unchanged. This test does not establish parity with native FP32. See the [earlier paired precision results](iteration-56.md).

## What the camera measures

The browser decodes the same 960 × 512 CAM_F0 JPEG sent to C1 in parallel with the bridge request. A connected-component search in the upper frame checks colour, size, spacing, pitch and the darkness of the housing. The strip detector projects 2.2 m cross-sections over a level road through the C1 Brown–Conrady calibration. At least 17 of 23 samples need a bright marking with contrast both ahead and behind. This intentionally narrow detector targets the two overhead repeaters at Market.

The controller needs two associated red pairs with compatible stripe ranges. Between observations it integrates ego speed at the 10 Hz planner cadence. The target bumper gap is 3 m plus 0.5 m for range uncertainty. Intervention begins at a remaining stopping distance of 0.15 v + v² / (2 × 2.8) metres with v measured in m/s. The commanded deceleration uses v² / (2 d) with half a sample of travel deducted, a stronger minimum inside the final 0.45 m and a stationary hold. It compensates for the simulator’s rolling and speed-dependent drag. Brake demand can only rise relative to C1 and throttle can only fall. Once active it requires three successive green observations in the lower lamps of the same tracked pair. The apparent separation is predicted during brief occlusions with a 3.7 m housing spacing assumption.

### Review and limits

* [Archived browser scan](../evidence/signal57-pixels.json) covered 1,621 original planner images from seven 0.54 drives. Of 220 straight and 134 turning frames, the paired colour detector returned 144 and 102 observations. The rest were unknown. The paired results agreed with the evaluation signal clock on these two drives. With red ahead and the bumper within 22 m, the two runs yielded 39/39 and 31/31 red detections. Only 35 and 27 had stripe ranges. Median absolute range errors on those frames were 0.064 and 0.045 m. Maximum errors were 0.391 and 0.260 m. No stripe was accepted in the other five drives. The scan took 4.0 ms median and 6.7 ms p95 including decoding on this PC.
* These images were used to develop the detector. Adjacent frames are correlated. Performance on a different road, lens, lamp arrangement, grade, weather or illumination is unknown. A painted road feature and unrelated lamps can produce a false stop. The short range of the stripe search can also lead to late, strong braking.
* [Projected lamp experiment](../evidence/signal57-occlusion.json) uses ideal stripe range, synthetic lamp discs, six speeds from 4 to 14 m/s and zero through five missing frames. All 36 trials released on a matching green pair and held on displaced lamps. This tests association under simplified motion. It does not measure real-world detection accuracy.
* The first development drive stopped 2.12 m before the line for just 0.283 s on red. It crossed on green and drifted 5.29 m. Review exposed a false release on a different pair of green lamps and a failure to release after occlusion. The revision tracks lamp positions and compensates for approach motion. It also checks camera order and the original trajectory controls, aborts stalled decoding and preserves planner history on Replay entry. The final CPU review scored this feature 9/10. The full JavaScript suite passed 224 tests.
* A development rerun hit an outdated version assertion in the test runner. A [separate interrupted attempt](../evidence/signal57-timeout.json) recorded 184 replies before a local transport timeout at tick 1104. Its offline outcome was excluded from the completed-drive metrics. The harness now reads the runtime detector version and rejects incomplete deliveries. The Spark status check showed another active workload. No GPU work, lease, service or file change was made on that machine during this experiment.

## Reproduction and integrity

The four drives used the installed browser server and bridge on G, except for the disposable test harness in the working copy. They produced 4,216 images and 2,106 recorded states over 13 ZIP parts. The largest ego position difference during 60 Hz reintegration was below 2 × 10⁻¹⁴ m. Both assisted runs also resumed an unrecorded paused trip after reselecting Sync, attempting a late recording start and opening Replay. The first completed tick remained zero and the next was six.

The [replay mutation check](../evidence/signal57-integrity.json) assembled the four straight-drive clips supplied in reverse order and rejected all five deliberately altered copies. These consistency checks do not authenticate an externally supplied recording.

Run the following commands at the project root with the development dependencies, local Chrome and FFmpeg. They read saved runs and regenerate the measurements and videos. They do not need the REFe GPU bridge.

```text
node tools/signal-review.mjs signal turn
node tools/signal-pixels.mjs --assisted --all
node tools/signal-pixels.mjs --stock --all
node tools/signal-occlusion.mjs
node tools/signal-integrity.mjs
node tools/signal-contact.mjs
node tools/quick-film.mjs --assist57 --all
```

For fresh drives use [the browser harness](../tools/trip-refe.mjs) with the local model environment. Fresh runs write the same evidence names, so keep the published archives in a separate copy. Use arguments `6 0 350` for the straight and `9 8 400` for the turn followed by `--disk --audi --revision=57 --windshields --engine=trt-graph --fast --ticks=6`. Add `--camera-brake` for an assisted run. A new launch can produce different camera bytes and trajectories.


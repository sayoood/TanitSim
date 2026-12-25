# REFe C1 closed-loop controller comparison

**Decision for build 0.54.0** — Keep **Original** and **Near side** as the startup settings. The new controller stopped the repeated full-brake requests and corrected the left snap on the recorded examples. It failed all six A6 driving checks, crossed two red signals and lost the Q4 benchmark. The additional acceleration experiment caused two road-edge contacts. Both test series used the existing model weights.

[Measured totals](../evidence/summary54.json) · [Paired control samples](../evidence/fixed54.json) · [Installed controls](../evidence/control54-settings.jpg) · [Prior six scenarios](iteration-52.md) · [Q4 with A6 cabin](iteration-53.md)

## Try the changes

1. Close any running REFe bridge window, reopen **Start REFe.cmd** and refresh the simulator. Use **Start TaniWorld.cmd** if the simulator is closed.
2. Before starting a trip, choose **Simulation settings → REFe control → Short horizon + DDC** and **Weather & time → Main signals → Near + far side**. The settings are independent, so each can be changed in isolation. Recording and driving lock them.
3. Choose the calibrated C1 rig, then **Navigator → REFe · synchronized**. The comparison used 10 Hz, standard serial JPEGs, fast capture and the TensorRT FP16 vision engine with CUDA graphs and an FP32 planner. The Q4 with A6 cabin remains the startup car. Select the A6 Sportback to reproduce the first six comparisons.

## Seven closed drives

The left half of every film shows the archived run. The right half shows a fresh closed drive with the changes. Both halves replay actual front camera inputs at 10 frames per simulated second. The earlier stream holds its final image while its endpoint is displayed. The scenes diverge as speed and heading change.

| Scenario · video | Original | Short horizon + DDC with repeaters | Logs |
| --- | --- | --- | --- |
| [Lead vehicle](../evidence/TaniWorld-quick54-follow.mp4) | 163.34 m, no matched interval | 24.36 m in 26 s. Peak sampled speed 1.51 m/s. No matched interval. | [4 → 14](../evidence/quick54-follow.json) |
| [Market right turn](../evidence/TaniWorld-quick54-turn.mp4) | Red at tick 608, left the route | Red at 574, turned wide and hit a vehicle. Peak approach error fell from 2.40 to 0.60 m. | [9 → 8](../evidence/quick54-turn.json) |
| [Unmarked Stone Lane](../evidence/TaniWorld-quick54-unmarked.mp4) | Vehicle contact at 8.55 m | No contact in 30 s. Only 21.04 m covered, minimum right-half clearance −1.06 m. | [5 → 6](../evidence/quick54-unmarked.json) |
| [Market stop and restart](../evidence/TaniWorld-quick54-signal.mp4) | Green at 984, then vehicle contact | Red at 861 with no qualifying stop, then off route. | [6 → 0](../evidence/quick54-signal.json) |
| [Tight bends](../evidence/TaniWorld-quick54-bends.mp4) | Vehicle contact at 38.05 m | Road edge at 51.61 m before circle entry. One emergency traffic clamp. The bends were never reached. | [2 → 12](../evidence/quick54-bends.json) |
| [Orchard first exit](../evidence/TaniWorld-quick54-circle.mp4) | Vehicle contact before entry at 42.28 m | Entered, struck the island at 72.94 m. No valid exit. | [2 → 11](../evidence/quick54-circle.json) |
| [Q4 to Canal Passage](../evidence/TaniWorld-quick54-q4.mp4) | Directed gate crossed after 101.10 m in 24.53 s | Still driving at the 31 s horizon after 55.57 m. Peak route error 3.99 m, no contact. | [0 → 7](../evidence/quick54-q4.json) |

The A6 comparisons used the same six [checks](../tools/cases.mjs), routes, vehicle, seed 42 and reference dynamics as the prior assessment. The separate Q4 check requires the simulator's directed **reached** event without contact or emergency traffic clamps. A stationary timeout fails. Five originals used 0.51, Stone Lane used 0.52, and Q4 used 0.53. The reruns used 0.54. One run per setting and scenario cannot establish a safety rate or isolate each change.

| Six A6 drives only | Original | Updated |
| --- | ---: | ---: |
| Scenario checks passed | 0/6 | 0/6 |
| Closed-loop replies | 1,096 | 1,311 |
| Simulated seconds | 109.38 | 130.98 |
| Full brake requests, at least 99.99% | 24 | 0 |
| Stop and restart cycles | 9 | 0 |
| Brake requests above 10% | 142 | 1 |
| Minimum acceleration at request time | −9.69 m/s² | −1.13 m/s² |
| Right commands on the two ordinary road runs | 364 | 0 |
| Ego contacts | 4 | 3 |
| Emergency traffic clamps | 5 | 1 |

A cycle starts after reaching 3 m/s, falls below 0.5 m/s and returns to at least 3 m/s. The lower speed in several reruns reduced opportunities for this cycle. Only one A6 reply requested more than 10% brake. Fewer braking events alone are a poor indicator of driving quality.

## Isolating the controller

[Fixed-path test](../tools/fixed54.mjs) applied each controller to the same 1,096 original A6 winning trajectories and speeds. It preserved the original predictions with no simulated feedback. Among the 142 observations with original brake above 10%, normalized left requests below −0.30 fell from 64 to zero. The most negative request changed from −0.780 to −0.222. Mean braking fell from 49.6% to 24.5%. Among the 24 original full-brake observations the revised mean was 57.7% and maximum 72.8%.

For the reported Market tick 282, speed was 2.024 m/s and waypoint 5 was 0.140 m forward and 0.242 m left. The normalized request changed from −0.7798 to 0. Brake changed from 0.6336 to 0.3577. This directly demonstrates the correction on that sample. The closed-loop outcomes also reflect different selected trajectories, images and dynamics.

## What changed

- [Speed and steering](../tools/tracking.py) use the chord length between predictions at 0.2 and 0.6 seconds divided by 0.4 seconds for a forward-moving segment. This approximation differs from the length along both segments. The controller compensates the simulator's rolling and aerodynamic losses for a moving target. Its unsaturated braking gain on a straight constant-acceleration plan is 1.9 × 0.4 = 0.76, down from about 1.66. A true zero target can still request full braking.
- Pure pursuit interpolates along the predicted polyline from the rear axle at 3.5 + 0.5 × speed metres, limited to 3.5–12 m. Steering is zero for a target behind the axle or within 1.5 m. It rises smoothly to full authority at 3.5 m.
- The model receives acceleration limited to −3.5 through +2.5 m/s², while recordings keep the raw measurement. This stateless clamp requires no filter warm-up. No sampled acceleration in the seven revised drives reached the limit. The limit therefore cannot explain the observed improvement by itself.
- The bridge passes the actual tire steering angle in radians to slot 5. TaniWorld's right-positive angle is negated for the model's left-positive yaw convention. The inspected historic kinematics bank used zero there. This is a change to the input distribution. The sixth score, driving direction compliance, multiplies the existing score in native and TensorRT ranking. It does not enforce traffic-light compliance.
- Ordinary curves now request straight. Market turns and assigned roundabout exits retain directional commands. The alternative signal layout adds synchronized 3D main-road heads across the junction. The camera rig, distortion and input ordering are unchanged. No traffic-light phase, privileged route geometry, leader state or simulator pilot controls were supplied to REFe.

## Controlled camera check

The installed browser rendered a stationary Q4 at Market with the front bumper 4.60 m before the line at 9.60 s. Both renders used the same calibrated CAM_F0 pose. Two far-side red heads appear over the lanes with the new setting. A near-side red signal remains visible at the right edge in this particular pose. The [browser log](../evidence/control54-browser.json) counts scene meshes, including those outside the frame. The controlled pair is separate from the moving A6 observations at [original tick 576](../evidence/Market-original-576.jpg) and [updated tick 576](../evidence/Market-updated-576.jpg).

![Near side only](../evidence/control54-near.jpg)

![Near and far side](../evidence/control54-far.jpg)

## Acceleration experiment

In the revised lead-vehicle run at 3 s, C1 predicted about 12 m forward at 4 s while requesting very little immediate acceleration. A separate [test bridge](../tools/pace54.py) fitted positive acceleration from the two-second prediction, requiring continued forward progress at three seconds and a positive short-horizon speed error. It retained steering and braking and marked every response with the experimental accelerator ID. No normal launcher enables it.

- [Lead vehicle comparison](../evidence/TaniWorld-fit54-follow.mp4) reached 9.49 m/s and travelled 108.79 m in 15.93 s before hitting the road edge, with zero qualifying following time. [Telemetry](../evidence/fit54-follow.json)
- [Q4 comparison](../evidence/TaniWorld-fit54-q4.mp4) hit the road edge after 60.38 m at 20.32 s. [Telemetry](../evidence/fit54-q4.json)

Neither passed. Restoring acceleration exposed substantial lateral error. The next model comparison should retain both Market red-light clips and the drifting Q4 run, score the stop line and lane boundaries separately, and change one conditioning or scoring input at a time.

## Repeat on the installed project

A [second Market turn](../evidence/confirm54.json) used the simulator and bridge installed on G after restoring the original startup settings and explicitly opting into both new settings. This run is outside the seven primary comparisons. It also crossed on red, at tick 572, then contacted a vehicle at 54.09 m. All 113 decisions used REFe and none requested full brake. Replaying its recorded controls reproduced its contact and distance.

The [comparison](../tools/confirm54.mjs) found identical saved configuration, camera rig, build and engine. Camera JPEGs and path coordinates first differed at tick 6 and the winning proposal index at tick 42. A fresh closed-loop rerun is sensitive to small differences. Use the archived ZIPs for exact inspection of a specific failure.

## Timing, evidence and review

The PC RTX 4060 ran four fresh 960 × 512 images per prediction, with one control every six 60 Hz simulation ticks. The seven revised archives contain **6,504 camera images** including terminal frames and **1,621 replies**. Across those replies, median dispatch-to-response latency was **188.1 ms**, p95 **200.7 ms** and **zero** met 100 ms. The runs achieved 0.335–0.412× real time including capture and saving. The simulation held its clock during inference. Neither the real-time target nor equivalence to native FP32 was established. No training or remote job ran for these tests.

[Review the recordings](../tools/quick-review.mjs) with `node tools/quick-review.mjs --all`. This checks archive hashes, trajectory controls, camera headers and 60 Hz reintegration against recorded states. Run `node tools/summary54.mjs` to [aggregate](../tools/summary54.mjs), `node tools/fixed54.mjs` for the paired samples, then `node tools/quick-film.mjs --all` to [encode](../tools/quick-film.mjs) and check frame counts with FFmpeg. For the two additional drives use `--pace54 follow q4` in place of `--all` for the review and film scripts. Each per-scenario JSON lists its replay ZIPs. Load all parts of one run together in Replay.

The independent reviewer regenerated all 1,621 revised commands, verified ZIP hashes and checked the corrected Q4 gate and multipart replay. Across 500 synthetic trajectories the largest Python versus JavaScript control difference was 9.44 × 10⁻¹⁶. The cumulative project review remains 80/100, including 7/10 for realism and physics, 3.5/10 for speed, 8/10 for configurability and 6/10 for driving evidence. These are engineering judgments. The actual model pass counts are reported separately. All 210 JavaScript and four Python tests passed.

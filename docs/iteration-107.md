# Orchard Circle camera and closed-loop review

[Watch four drives in 53 seconds](../evidence/Orchard-Loop-107.mp4) · [Compare the images](camera107.html) · [Inspect path choices](choice107.html) · [Business presentation](showcase.html)

**Unassisted REFe missed the third exit in daylight and at night.** With an external steering controller, a timed exit command and extra throttle on 38 decisions, the Q4 reached Mill Road twice without contact. The two successes demonstrate assisted operation. They do not establish independent driving capability.

## What happened on the road

| Drive | Time from handoff | Outcome | Peak route error | Extra throttle | Median model time | Median test cycle |
|---|---:|---|---:|---:|---:|---:|
| [Unassisted day](../evidence/drive107-installed-day-new.json) | 12.43 s | Off route | 7.044 m | 0 of 125 | 194.32 ms | 298.89 ms |
| [Unassisted night](../evidence/drive107-installed-night-new.json) | 2.13 s | Hit the road edge | 2.017 m | 0 of 22 | 190.86 ms | 276.83 ms |
| [Assisted day](../evidence/drive107-installed-day-new-branch-continuous.json) | 28.50 s | Crossed goal | 0.196 m | 11 of 285 | 192.11 ms | 283.52 ms |
| [Assisted night](../evidence/drive107-installed-night-new-branch-continuous.json) | 34.43 s | Crossed goal | 0.201 m | 27 of 345 | 185.08 ms | 256.19 ms |

The [test harness](../tools/drive105.mjs) ran the installed 0.107.0 build from G in Chrome. The route pilot drove the Q4 from zone 2 to tick 1110, already on the circle, at 6.37 m/s. The goal in zone 12 lay 133.65 m ahead along the plan. A local [REFe worker](../tools/drive105.py) on the RTX 4060 received four new calibrated images, ego dynamics and a discrete navigation command every six physics ticks. TensorRT handled vision with mixed precision and the planner ran in FP32. Every response affected subsequent images. All four runs used the feedback tracker. The clock paused between decisions, giving 10 decisions per simulated second.

The [unassisted tests](../evidence/review107-raw.json) used the standard model selection and tracker. Both received the left command indicating the third exit throughout their runs. At handoff the normalized steering requests were −0.140 by day and −0.147 at night. The separate route controller requested −0.277 at the same pose. The two variants started with matching camera bytes within each lighting condition. This comparison alone cannot isolate the cause of the failures.

In the [assisted tests](../evidence/review107-assisted.json) a [route controller](../src/route-polyline.js) replaced every steering command. A right command indicated the third exit from 12 to 3 m before it. The [preview controller](../tools/preview106.mjs) could raise throttle after persistent low-speed forecasts. REFe still determined braking. These interventions remain confined to the experiment. The [previous signal check](iteration-106.md) found that preview could encourage departure while stopped at a red light. The experiment has no independent authority to determine when the road is clear.

The model clock excludes browser and transport costs. The test cycle includes the camera update and capture, front display, Playwright transfer, local worker exchange, applied control and simulator steps. It excludes the separate recording and hash checks. The first daytime cycles took 10.60 and 5.31 seconds respectively, including worker initialization. None of the 777 model calls or test cycles completed in under 100 ms. The distributions include cold samples. They characterize this synchronous harness.

The [silent engineering film](../evidence/Orchard-Loop-107.mp4) uses the recorded front images at 10 fps and holds the last observation when a drive ends. The second chapter starts at 15.5 seconds. The film is separate from the business presentation. [Encoding script](../tools/film107.mjs) · [Chapter and file hashes](../evidence/Orchard-Loop-107.json) · [Sample frames](../evidence/loop107-frames.jpg)

## Training data

The [verifier](../tools/review105.mjs) checked all 3,108 JPEG hashes against the bytes read by the model, recomputed controls, and replayed every physics step. The final pose check allows numerical differences below 0.0000001 between Node and Chrome for floating-point quantities. It checks categorical outcomes, ticks, contacts and actor IDs exactly.

The [label generator](../tools/labels105.mjs) produced [777 decision records](../evidence/labels107.jsonl) across [four episodes](../evidence/episodes107.json). Strategic fields contain origin, goal, instruction and route distance. Tactical fields contain candidate, score, command interventions, direction compliance and steering source. Operational fields retain raw and applied controls, ego motion and throttle adjustments. Each record links its four images to the archive by path and digest.

The trajectory labels contain predictions, achieved rear-axle positions in the local forward-left frame, validity flags and pointwise differences every 200 ms for four seconds. The achieved path depends on subsequent feedback and interventions. It is not an expert target. Of the overlapping windows, 40 include the route departure, 22 include the single contact, 636 have complete observations without these events and 79 end early at the destination. Future states are offline labels only. Keep linked observations in the same split to prevent leakage.

[Unassisted daytime archive](../evidence/drive107-installed-day-new.zip) · [Unassisted nighttime archive](../evidence/drive107-installed-night-new.zip) · [Assisted daytime archive](../evidence/drive107-installed-day-new-branch-continuous.zip) · [Assisted nighttime archive](../evidence/drive107-installed-night-new-branch-continuous.zip)

## What changed in the simulator

The hub and both terminal roundabouts use 1,157 shaped curb blocks in three merged meshes. The inner edge follows the island profile. The outer verge slopes down to the field. The model uses a 150 mm nominal width and a beveled top, informed by the [Mialanes T2 section](https://www.groupe-mialanes.fr/fr/activites/mialanes/travaux-publics/bordures-caniveaux/documents/bordures-t2.pdf). The apron and exposed heights are adapted to the simulation. The three-dimensional sign backs include folded rails, clips, bolts, caps and footings, based on the [AB3a and M9c hardware](https://www.magequip.com/panneau-cedez-le-passage-ab3a-m9c.html) and an [80 × 40 mm galvanized support](https://prozon.com/poteaux-supports-brides-et-fixations-pour-panneaux/3-poteau-80-x-40-mm-pour-panneaux-en-acier.html).

The island now uses 396 instanced plants with raised leaves and cupped flowers. The outer planting uses 176 shrub crowns. An existing planting texture supplies color. These are modeled shapes built from code and [existing materials](assets.md). No new SAM 3D scan went into this revision. Close foliage still looks stylized. Some distant vegetation and other areas retain cutouts. These images have no validated equivalence to real sensor data.

The [scene tests](../tests/scene107.test.mjs) cover the updated geometry, material ordering and recording behavior. New road recordings save the scene version in each frame. Earlier recordings without that flag retain their earlier geometry. Material ordering also applies to the earlier geometry, so this preserves the objects without promising pixel identity against past builds. The changes leave vehicle physics, camera calibration, model weights, default inference mode and live controls alone.

## Repeating the same observation

[Capture procedure](../tools/orchard107.mjs) · [Installed images](../evidence/orchard107-installed.zip) · [Image verification](../evidence/orchard107-installed-report.json) · [Verifier](../tools/review107.mjs)

A Q4 route pilot drove from Orchard Circle toward Mill Road. At ticks 850, 1044, 1110, 1170, 1440 and 1680 the camera test alternated between earlier, updated and earlier scenery, keeping pose, dynamics, navigation, time and calibration fixed within each set. Each pose has a daylight and night capture, plus winter snow at tick 1110. Of 52 paired camera frames, 48 changed with the new geometry. All 52 restored earlier views matched their initial JPEGs exactly. All 104 installed images matched the staging capture. The first cold winter capture took about 1.7 seconds. Short warm measurements cannot be used to predict switch time.

A second experiment replayed the same controls from [day](../evidence/drive106-stage-day-new-branch-continuous.json) and [night](../evidence/drive106-stage-night-new-branch-continuous.json) for twelve decisions each. It checked the vehicle state before taking four calibrated 960 × 512 images at every decision. The 96 unique combinations are camera, time of day and physics tick. Each session ran two passes. The table counts a change when at least two hashes in that combination differ. Capture timings only measure the four-camera capture call in this experiment.

| Capture | Sessions | Images | Combinations that varied | Median | p95 |
|---|---:|---:|---:|---:|---:|
| [Earlier geometry](../evidence/packets107-stage-report.json) | 4 | 768 | 11 of 96 | 38.35 ms | 71.39 ms |
| [Same geometry with fixed order](../evidence/packets107-ordered-report.json) | 4 | 768 | 0 of 96 | 32.00 ms | 65.65 ms |
| [Installed geometry with fixed order](../evidence/packets107-installed-report.json) | 2 | 384 | 2 of 96 | 55.70 ms | 101.63 ms |

In the first group, all 11 changes affected the left image. One session differed from the other three. Between 36 and 304 decoded RGB pixels changed, by at most 14 code values per channel. A [diagnostic readback](../evidence/light107-stage-report.json) had found no differences in a smaller set. It used serial captures and additional GPU reads. The ordinary batched capture exposed the issue.

Three sorts opaque materials using allocation IDs. Asynchronous object loads could allocate those IDs in different orders. [Moving individual materials](../evidence/layers107.json) reproduced the differing JPEG hashes at ticks 1128 and 1170. The [updated loader](../src/prop-order.js) issues shared prop and site materials in manifest order once after loading. It retains the original geometry and texture buffers. This addresses one source of variation. The trials were sequential and do not isolate a speed effect.

Two right-camera combinations still varied on the installed build, both at tick 1110, including within a single session. The daytime change occupied pixels 872–879 and rows 24–31. The nighttime change affected 39 pixels in columns 168–175 and rows 408–415. In both cases the maximum absolute difference was 2 out of 255. The earlier rear-camera variation from [iteration 106](iteration-106.md) remains unexplained. Use the original stored camera bytes for matched engine tests.

[Capture script](../tools/packets107.mjs) · [Pixel comparison](../tools/compare107.py) · [Original archive](../evidence/packets107-stage.zip) · [Fixed-order archive](../evidence/packets107-ordered.zip) · [Installed archive](../evidence/packets107-installed.zip)

## Precision and image sensitivity

[Paired experiment](../tools/infer107.py) · [Measurements and hashes](../evidence/infer107.json) · [Pilot comparison](../evidence/paths107.json) · [Recalculation](../tools/paths107.mjs)

The first test used 24 paired observations comprising 13 scenery changes and the 11 earlier left-camera discrepancies. The model ran twice per pair, alternating the order of the two inputs. The engines ran in separate blocks after three warmups. Native FP32 ran with TF32 disabled. Timings include JPEG decoding through synchronized control generation. They exclude capture, transport, post-run validation and hashing.

| RTX 4060 engine | Samples | Median | p95 | Under 100 ms |
|---|---:|---:|---:|---:|
| Native FP32 | 48 | 1,235.91 ms | 1,272.69 ms | 0 |
| TensorRT graph and FP32 planner | 48 | 186.88 ms | 197.73 ms | 0 |

Changing the scenery changed the selected index on 4 of 13 pairs in each engine. Across the 20 predicted waypoints, the largest difference was 4.084 m for FP32 and 4.086 m for TensorRT. Both occurred at daylight tick 1440. In FP32, the four-second endpoint gap to the route pilot fell from 9.38 to 5.30 m there. At night at tick 1680 the same measure rose from 1.87 to 5.37 m. The pilot supplies one possible path. The changes do not establish a general accuracy improvement.

For the 11 earlier left-camera variations the selected index stayed the same in both engines. The largest prediction differences were 5.29 mm in native FP32 and 4.92 mm in TensorRT. A [follow-up replay](../evidence/ranking107.json) of both newly observed right-camera changes showed the same candidate in all four comparisons. The maximum predicted position change was 0.071 mm for FP32 and 0.792 mm for TensorRT. These fixed-input results cannot predict accumulated drift once new controls affect future images.

On the revised scenery the two engines chose the same candidate on 12 of 13 observations. At daylight tick 1044 the graph selected candidate 57, with candidate 1 just 0.000178 behind it. Native selected 1. Their paths differed by up to 1.427 m, and the maximum normalized control difference was 0.00450. The [existing review mode](../tools/ranking107.py) reruns FP32 at a score gap no greater than 0.0001. It never triggered across these 24 updated inputs. The returned raw tensors matched native on zero of 24.

## Can a wider review threshold recover the disagreements?

[Full replay procedure](../tools/margin107.py) · [145 matched observations](../evidence/margin107.json) · [Independent check](../tools/check107.mjs) · [Comparison with 224 earlier observations](../evidence/check107.json)

We excluded the handoff from both unassisted episodes and processed all 145 remaining observations alternately in graph-first and native-first order. The mixed graph reproduced every recorded path and control. Median inference was 185.30 ms for the graph and 1,225.95 ms for native. No observation met the 100 ms target. The engines agreed on pedal category in every case and on the chosen index in 142 of 145 cases. No exact control triplet matched. The three different choices were all runner-up candidates on the graph.

| Lighting | Tick | Graph → FP32 | Graph score gap | Peak path difference | Max control difference |
|---|---:|---|---:|---:|---:|
| Day | 1278 | 5 → 63 | 0.000300 | 0.936 m | 0.10026 |
| Day | 1422 | 58 → 29 | 0.000313 | 0.800 m | 0.00758 |
| Night | 1212 | 54 → 45 | 0.001056 | 2.779 m | 0.01225 |

The following offline estimates add each measured native processing time to the graph processing time when the two highest scores are within the stated gap. They omit review overhead and assume the inputs stay fixed. They do not measure an alternative closed-loop drive.

| Maximum gap for review | Native reruns | Remaining index differences | Largest residual path difference | Estimated mean time |
|---|---:|---:|---:|---:|
| Disabled | 0 | 3 | 2.779 m | 185.67 ms |
| 0.0001 | 5 | 3 | 2.779 m | 227.90 ms |
| 0.0005 | 16 | 1 | 2.779 m | 320.88 ms |
| 0.001 | 31 | 1 | 2.779 m | 448.09 ms |
| 0.002 | 54 | 0 | 0.060 m | 643.19 ms |

A threshold of 0.0005 caught the single index mismatch on the [older 224-frame set](iteration-73.md) but missed the largest path change here. A threshold of 0.002 recovered all selected indices in this new sample at considerable cost. It still left a 6 cm difference in a predicted path. These data do not support changing the live threshold or claiming equivalence. The affected episodes should stay outside any final validation set.

## Which camera features affected the choice?

[Inspect the four discrepancies](choice107.html) · [Feature experiment](../tools/features107.py) · [All 128 combinations](../evidence/features107.json)

The [trajectory viewer](choice107.html) projects the two predictions onto the recorded front and left images. Select a tick and adjust the horizon from 0.2 to 4 seconds. The overhead plot keeps equal scales on both axes. The [projection code](../tools/project107.mjs) converts rear-axle positions using the Q4's 1.324 m offset, recorded camera mount and Brown–Conrady distortion. It assumes a level road plane and ignores occlusion. The overlays are drawn in a separate canvas and never enter inference. The [browser checks](../evidence/choice107-installed.json) cover every frame and both views at two widths.

We compared all 16 ways to combine native and mixed vision features for four previously discovered candidate changes and four close calls that already agreed. Both engines processed the same full-resolution images. The experiment exchanged entire per-camera feature arrays before the FP32 planner. All-native and all-mixed endpoints had to reproduce their respective recorded output hashes. Native front features alone recovered one of four changed choices. Native left features alone also recovered one. Using both recovered all four and retained all four agreeing choices. These eight observations were deliberately selected.

### Selective two-camera rerun

The [offline controller experiment](../tools/selective107.py) ran the four-camera TensorRT graph first. If the two highest scores were within 0.002, it recomputed front and left features as a two-image native FP32 batch on the same GPU. It kept the right and rear graph features from that exact observation, then ran the FP32 planner again. Every image was current. This uses a different batch shape from the feature substitution experiment above. All 454 first-stage graph hashes matched the archived graph outputs.

| Archived set | Inputs | Reruns | Index differences before → after | Median | p95 |
|---|---:|---:|---:|---:|---:|
| Unassisted Orchard Circle | 145 | 54 | 3 → 0 | 190.37 ms | 799.63 ms |
| Seven driving sequences | 224 | 71 | 1 → 0 | 186.96 ms | 778.40 ms |
| Additional recordings | 85 | 56 | 0 → 0 | 773.58 ms | 783.66 ms |

The overall candidate agreement improved from 450/454 to 454/454. The 181 reruns took a median 775.92 ms including the initial graph call. The other 273 took 185.42 ms. The combined median was 190.21 ms, mean 422.75 ms and p95 786.74 ms. No observation met the 100 ms goal. The maximum remaining path difference was 0.116 m and the largest normalized control difference was 0.00462. No control triplet or raw output matched exactly. These are development recordings, including the observations that motivated the choice of cameras. This is neither a blind accuracy test nor a live deployment. No option or threshold changed in the simulator.

[Selective rerun data](../evidence/selective107.json) · [Independent numerical checks](../tools/verify-features107.mjs) · [Verified timing summary](../evidence/verify-features107.json)

## Verification notes

The installed application passed 416 JavaScript tests and the local Gymnasium checks. The [viewer test](../evidence/viewer107-installed.json) checked camera files, keyboard operation and layout at [1440](../evidence/viewer107-installed-1440.jpg) and [390](../evidence/viewer107-installed-390.jpg) CSS pixels in desktop Chrome. The evidence film has 530 H.264 frames at 1920 × 1080. The label audit found 775 unique input identifiers among 777 rows. Each lighting condition shares the handoff between its two variants.

Run the following checks from the project directory. The checks regenerate summaries. Make a separate working copy before repeating captures or inference, since the research scripts reuse evidence filenames. GPU experiments depend on the verified private checkpoint, local graph engine and PC environment. The historical sorting experiments use the original 0.103.0 geometry and loader. Their material IDs are specific to those runs.

```powershell
npm.cmd test
node tools/review107.mjs --installed
python tools/compare107.py --tag installed --sessions 2
node tools/paths107.mjs
node tools/review105.mjs --orchard-107
node tools/review105.mjs --orchard-107 --continuous-106
node tools/labels105.mjs --orchard-107
node tools/check107.mjs
node tools/verify-features107.mjs
```

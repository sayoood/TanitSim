# Mill Road and the third exit

[Compare the recorded paths](exit108.html) · [Watch build 0.108](../evidence/Orchard-Mill-108.mp4) · [Watch the earlier pair](../evidence/Orchard-Paint-108.mp4) · [Watch without extra throttle](../evidence/Orchard-Vision-108.mp4) · [Business film](showcase.html)

**The camera-assisted Q4 crossed the Mill Road gate in both lighting conditions with zero contacts on build 0.108.0. Without extra throttle on the earlier scene, it reached the gate by day and stopped at night.** All new runs started with the vehicle already moving on the roundabout. No test in this series demonstrates autonomous entry. The software never supplied a route polyline or an ideal steering angle to the model or the new controllers. Navigation still supplied the discrete turn instruction. The camera controller and extra throttle each count as assistance.

## What the camera changed

At the original handoff the Q4 was steering 9.5° left. The position tracker asked for about 4.6° left. The headings in the same REFe forecast supported a stronger turn. The first [steering experiment](../tools/curvature108.mjs) estimated curvature from the chord length d and heading change h using 2 sin(h / 2) / d. It took the middle two estimates from 1.0, 1.2, 1.4 and 1.6 seconds. The controller kept the original command for insufficient support and reduced its reliance on heading at low speed. An early version turned too far into the island. Subsequent runs capped the heading contribution at 85% and reduced it as speed fell below 5.5 m/s.

The [front camera estimator](../tools/paint108.py) uses the recorded 960 × 512 CAM_F0 JPEG, its Brown–Conrady calibration and the Q4's 1.324 m rear offset. It projects ground samples 5–18 m ahead, searches for bright ridges with darker neighbours on both sides and fits the midpoint between two candidate markings. It needs at least seven supporting slices across at least four metres. It rejects unreliable fits. Where supported, the steering controller can give this estimate up to 90% weight. The video draws the fitted segment after capture. The line never appears in model input.

This is a local flat-road estimator. It assumes paired bright markings and does not determine the correct lane at an intersection. The model still guides the first section of the circle. Testing on unmarked, snow-covered, sloping and heavily occluded roads is outstanding. The estimator remains confined to the experiment.

## Outcomes

A route pilot brought the Q4 from zone 2 to tick 1110 at 6.37 m/s. The recorded experiment begins there. The goal is the directed Mill Road gate in zone 12, 133.65 m along the itinerary. A pass requires the moving car to cross the gate with acceptable position and heading. The simulator does not require the car to stop there.

| Control method | Daylight | Night | Peak route error in metres, day / night |
|---|---|---|---|
| [Standard tracker, previous study](../evidence/review107-raw.json) | Off route | Road edge | 7.044 / 2.017 |
| [Exit cue alone](../evidence/review108-cue-installed.json) | Splitter contact | Road edge | 2.153 / 2.017 |
| [Heading alone](../evidence/review108-yaw-installed.json) | Off route | Vehicle contact | 7.074 / 6.698 |
| [Heading and exit cue](../evidence/review108-both-stage.json) | Splitter contact | No progress | 1.121 / 0.567 |
| [Capped heading, cue and speed assist](../evidence/review108-preview-stage.json) | Splitter contact | Splitter contact | 0.467 / 0.397 |
| [Add lane measurements, staging](../evidence/review108-paint-stage.json) | Crossed in 30.67 s | Crossed in 35.37 s | 0.287 / 0.169 |
| [Repeat on installed 0.107](../evidence/review108-paint-installed.json) | Crossed in 30.67 s | Crossed in 35.37 s | 0.287 / 0.169 |
| [Keep lane measurements, remove speed assist](../evidence/review108-vision-installed.json) | Crossed in 62.08 s | No progress | 0.240 / 0.134 |
| [Camera and speed assistance on installed 0.108](../evidence/review108-mill-installed.json) | Crossed in 33.58 s | Crossed in 34.35 s | 0.445 / 0.185 |

The cue requests a right turn 15 to 3 m before the nominal third exit. With no cue the standard left command persists until 3 m before that exit. Daylight is 14:12 and night is 21:30. Every drive used fresh four-camera input, the same checkpoint and a simulation clock that waits for each control. Each treatment has very limited coverage. Different renders can diverge even on the first few camera packets. The daytime preview and first camera-assisted drives already differed at tick 1116, before lane assistance began. The night pair first differed in applied control at tick 1422 with identical images at that step.

The staging and installed 0.107 camera-assisted recordings matched across all 2,644 image hashes, 661 candidate indices and navigation commands. Controls and decision-end poses agreed to 1e-7. The camera estimate changed 250 of 307 daytime and 280 of 354 night steering commands. The [speed controller](../tools/preview106.mjs) increased throttle 4 and 24 times respectively. On the new 0.108 scenery it changed throttle 25 and 24 times. The model's original tracker retained braking.

With speed assist disabled the night drive stopped 108.09 m short. In the [night log](../evidence/drive108-vision-installed-night-new.json), decision 300 predicts effectively zero displacement at one second and 8.05 m at four seconds. The short-interval speed controller requests zero throttle. The longer preview can help restart motion but cannot tell whether a crossing is clear. [Earlier signal tests](iteration-106.md) showed an unsafe departure request at a red light. The experiment leaves live driving defaults unchanged.

## Independent measurements

The [geometry audit](../tools/audit108.mjs) used survey geometry after the run. On the straight between world x = −42 and −132 m with heading within 0.35 rad of west, the lane estimate was available in 192/192 daytime and 173/186 night decisions on installed 0.107. Median absolute error of the midpoint 8 m ahead was 4.73 mm and 4.07 mm respectively. The 95th percentiles were 10.74 mm and 10.24 mm. These figures describe detected pairs in this synthetic scene. They exclude missed detections and curves. The painted midpoint and the pilot's reference line differ by 91 mm on this section.

The PC used the local RTX 4060, TensorRT mixed precision vision and FP32 planning. Installed 0.107 camera-assisted median inference was 183.10 ms by day and 180.93 ms at night. Median capture-to-step times were 269.51 and 253.42 ms. The latter include Chrome display, rendering, extraction, transfer, model, steering and physics. Hashing and archival are separate. On 0.108 the medians were 178.49 and 179.49 ms for inference, and 238.19 and 232.01 ms for the full cycle. Other local tasks ran during some tests. These measurements include cold starts. None of the 4,335 decisions met the 100 ms inference target. The goal of exact native FP32 equivalence remains open. See the [earlier precision comparison](iteration-107.md).

## Scene review

The new [Mill Road model](../src/mill.js) has five draw batches and 13,108 triangles. The fixed tower uses existing stone albedo and normal maps, dimensional window surrounds, shutters, a plank door, a stepped timber cap and a weather vane. The rotating shaft carries four lattices with separate curved cloth panels. The design draws on the [Fontvieille heritage listing](https://pop.culture.gouv.fr/notice/merimee/PA00081268) and descriptions of [reference photographs](https://monumentum.fr/monument-historique/pa00081268/fontvieille-moulins-dits-moulins-de-rome-et-dalphonse-daudet). This is an original modeled landmark with the existing simulator proportions. No new reconstruction scan was used.

A left-camera review caught unsupported fence ends beside the driveways. One instanced mesh adds 28 end posts. New road recordings preserve the mill version. Earlier recordings retain the previous geometry. [Camera archive](../evidence/mill108-installed.zip) · [Paired captures](../evidence/mill108-installed.json) · [Left camera before](../evidence/mill108-installed-2100-day-old-CAM_L0.jpg) · [Left camera after](../evidence/mill108-installed-2100-day-new-CAM_L0.jpg)

The [installed check](../tools/check108.mjs) covered eleven matched poses and weather settings. Switching the scene version changed 40 of 44 camera hashes. Restoring the previous geometry reproduced 43 of 44 prior hashes. The right view at daylight tick 1500 changed on the repeat. Comparing the archived first passes against [staging](../evidence/mill108-stage.zip) also found just that view differing among 88 images. There, 62 pixels changed with a maximum channel difference of 2/255. The repeat audit stored only the camera names that matched, so these pixel counts describe the cross-installation comparison.

At handoff, the two installed builds already differed in three camera hashes by day and four at night. Both initially chose candidate 2. Normalized steering changed from −0.26448 to −0.25476 by day and from −0.27256 to −0.27217 at night. Candidate choice diverged at tick 1116. These experiments cannot isolate the effect of any single object. The new lane detector corrected 274 of 336 daytime commands and 257 of 344 night commands. Daytime peak deviation rose from 0.287 to 0.445 m. Night peak deviation rose from 0.169 to 0.185 m. Distant foliage, repeated shrub placement, surface variation and window reflections still need work.

## Training evidence and reproducibility

[Audit](../evidence/audit108.json) · [Episode index](../evidence/episodes108.json) · [Per-decision data](../evidence/labels108.jsonl) · [Capture harness](../tools/drive105.mjs) · [Replay verifier](../tools/review105.mjs)

The verifier checked 4,335 decisions across sixteen drives, 17,340 camera hashes, every applied control, every physics step, final states and contact identities. It recomputed lane measurements from the archived front JPEGs. The episode index records archive digests. The labels separate navigation intent, model choice, heading correction, lane observation, speed assistance, applied controls and achieved future poses. A validity mask distinguishes available 200 ms future samples up to four seconds from truncated trajectories. Repeated drives should stay in the same dataset split to avoid leakage.

Run these checks in a working copy with Node, NumPy and Pillow. Use TANI_PYTHON to select the interpreter. Repeating the simulation itself also requires Chrome, Playwright, the private checkpoint and the verified local GPU engine. Captures reuse filenames. Preserve the originals before repeating a drive. The earlier drives used 0.107.0. The installed 0.108.0 experiment uses the mill option.

```powershell
npm.cmd test
node tools/check108.mjs --installed
node tools/review105.mjs --curve108=mill --installed
node tools/labels105.mjs --curve108
node tools/audit108.mjs both-stage preview-stage paint-stage paint-installed vision-installed yaw-installed cue-installed mill-installed
node tools/exit108.mjs
```

To acquire fresh drives in a separate working copy, use `node tools/drive105.mjs --disk --installed --curve108=mill`. The control comparison uses [the verified experiment options](../tools/curvature108.mjs). The [video tool](../tools/film108.mjs) accepts `--mill` for the latest pair and `--vision` for the earlier runs without speed assistance.

The three films use the saved front frames at the simulation cadence of 10 Hz. Each holds its final observation after the drive ends. The business presentation is a separate production.

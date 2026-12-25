# Headlight glare in the rear camera

[Watch the matched camera passes](../evidence/TaniWorld-glare-47.mp4) · [Inspect the original image](../evidence/glare-47-base-lamp-b.jpg) · [See the revised image](../evidence/glare-47-local-lamp-b.jpg)

Use **Weather & time → Headlight glare → Lens**. Select **Vehicle reflections → Boulevard** to reproduce the other material settings used here. Both are optional. A new recording saves both options and keeps them fixed for the session. Older recordings without the option use the original glare.

## What the camera saw

The [previous drive](iteration-46.md) revealed a sharp cutout over the following car's grille. The old glow stopped where the bumper occluded the light sprite. An early attempt to move the glow closer failed. It shone through a test panel 40 cm in front of the light. That version was discarded.

The [revised shader](../src/glare.js) keeps the lights at their original depth. The material of the emitting vehicle projects its visible surface onto the two lamp planes. Where that surface would interrupt the glare, it adds the missing portion of the same optical halo. The lamp response falls with off-axis angle. The [screen test](../evidence/glare-47-screen.json) checked the original sprite depth at five distances from 8 cm to 1 m. A second test used two lamps recessed 6 cm behind their own body panel. A screen at 8 cm, 20 cm or 1 m blocked the light in all three trials. The synthetic board covers the entire image. Partial occlusion in a complex street remains an approximation.

The reviewer identified a colour mismatch in the first version. The corrected shader converts the lamp tint to the active output colour space before blending. This keeps linear camera targets and the sRGB display on their respective paths. The film and the camera and model results below were regenerated following that correction.

In the 960 × 512 rear camera at tick 486, the [review patch](../tools/glare-pixels.py) covers columns 520–651 and rows 330–374 of car 5. All 5,940 pixels have the same object ID. Among 10,784 horizontal or vertical neighbours within 1 cm of each other in depth, 65 brightness differences exceeded 64 on the 0–255 scale with Original. Lens produced zero. The 99th percentile fell from 47.17 to 15. Median brightness rose from 70 to 127. [The edge counts](../evidence/glare-47-edges.json) quantify the local discontinuity. A smoother grille does not prove a physically calibrated light response.

## Repeatability and sensitivity

The comparison film replays the prior drive's commands twice at each sampled pose, showing an original and revised view. It samples 20 images per simulated second, including intermediate poses between the prior drive's 10 Hz sensor samples. It uses the four-camera rig's calibration. It is not a timing test. The [shot log](../evidence/glare-motion-47.json) shows the starting and ending ticks and contact counts.

The [image comparison](../evidence/glare-47-deltas.json) uses eight observations at six ticks. Seven are night views and one is a daylight control. All have Boulevard reflections. Lens changed 24 of 32 calibrated JPEGs. Daylight yielded no change. All matched depth and object-ID digests, draw counts and triangle counts were preserved. The reviewer verified 192 JPEGs and 64 16-bit PNGs in the study before colour correction. The final rerun checked each of these files again. The unchanged and reset passes each repeated all 32 calibrated JPEGs exactly. The [two installed runs](../evidence/glare-47-confirm.json) matched all 64 calibrated JPEGs for the two settings. Five of 16 front display images differed between those installed runs.

An earlier [original A](../evidence/glare-47-initial-a.jpg) versus [original B](../evidence/glare-47-initial-b.jpg) repeat on the left camera differed on 36 of 491,520 pixels, by at most two channel codes. The difference was confined to one 8 × 8 JPEG block. The cause remains open. The later exact matches apply to those samples only.

[The planner comparison](../evidence/glare-47-plans.json) uses fixed observations and straight commands. Glare changed two of eight native selections and two of eight TensorRT selections. At the cross street the maximum predicted waypoint displacement reached 1.326 m and 1.327 m respectively. On the revised images the two engines selected the same proposal for all eight straight commands. None of their eight actuator triples were identical. The largest waypoint difference was 9.21 mm for straight and 28.76 mm including the hypothetical turns. One hypothetical turn changed steering sign. There is no basis for a zero-loss claim.

The [cost measurements](../evidence/glare-cost-47.json) alternate the two settings on the RTX 4060 over 24 pairs per action at each of two stationary pilot poses. Median paired changes were −0.10 and −0.59 ms for a front display frame, and −0.10 and +2.05 ms for four serial C1 JPEGs. Other PC work overlapped the test window. No speedup is inferred. All 186 automated tests passed.

The independent score stays at 10/20 for visual fidelity. [The crossing car](../evidence/glare-47-local-queue-r.jpg) remains too dark outside the boulevard lighting area. Daytime windows need depth and interior cues, and the street needs greater variety of shops, traffic and pedestrian movement.


## Live planner in synchronized simulation

[Watch all four actual cameras](../evidence/TaniWorld-REFe-glare.mp4) · [Run metadata](../evidence/REFe-nav-lens-boulevard-winter-serial47-0-7-trt-graph-fast-ticks6.json) · [Gate checks](../evidence/night-lens-47.json)

The PC ran TensorRT FP16 vision with CUDA graph and FP32 planning, C1 cameras and a 10 Hz synchronized controller on the 101 m straight to Canal Passage. Both optical options were enabled. The car crossed the line 0.875 m left of centre at 9.56 m/s. The run logged no contacts, emergency clamps or missed predictions in simulation time. It took 76.291 wall seconds for 20.767 seconds of driving through save, or 0.272× real time. Median request latency was 216.7 ms and p95 was 223.2 ms. None of the 208 replies met 100 ms. These timings include machine load. The film plays at simulated time.

[Part one](../evidence/REFe-nav-lens-boulevard-winter-serial47-0-7-trt-graph-fast-ticks6-1.zip), [part two](../evidence/REFe-nav-lens-boulevard-winter-serial47-0-7-trt-graph-fast-ticks6-2.zip) and [part three](../evidence/REFe-nav-lens-boulevard-winter-serial47-0-7-trt-graph-fast-ticks6-3.zip) contain 832 calibrated images and 416 state samples. The test reloaded all three parts into Replay and verified the stored options, navigation and actuator integration. As with the prior drive, crossing a straight destination once does not establish reliability on turns or a safe driving capability.

## Reproduction

These commands regenerate named files in a copy of build 0.47.0 with the project dependencies, configured bridge environment, Chrome and FFmpeg. The image study also needs the archived v46 drive.

```text
node tools/glare-study.mjs --disk
python -B tools/glare-pixels.py
python -B tools/glare-plans.py
node tools/glare-film.mjs --disk
node tools/glare-cost.mjs --disk
node tools/glare-study.mjs --disk --verify
node tools/trip-refe.mjs 0 7 410 --disk --revision=47 --boulevard --lens --snow-night --fast --engine=trt-graph --ticks=6
node tools/night-audit.mjs --lens
node tools/drive-glare.mjs
```


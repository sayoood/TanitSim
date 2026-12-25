# Lighting the pedestrian crossing

[Watch both renders](../evidence/TaniWorld-cross-49.mp4) · [Watch the four-camera drive](../evidence/TaniWorld-REFe-cross.mp4) · [Before](../evidence/cross-49-base-queue-side.jpg) · [After](../evidence/cross-49-local-queue-side.jpg)

Select **Weather & time → Night illumination → Crossings**. To match the test, also select **Vehicle reflections → Boulevard + side streets** and **Headlight glare → Lens**. The first choice affects the night scene beyond the junction as well. These controls are optional and fixed when the route or recording starts.

## What changed

The [lamp selection](../src/lamp-fade.js) uses the twelfth closest lamp as the outer radius. A smooth falloff in metres brings sources to zero at that boundary, instead of instantly swapping the eighth lamp. The same world-space query serves every camera. [Street lighting](../src/lighting.js) now illuminates clothing, cyclists, dark street hardware, and painted markings where modeled traffic beams strike them. The dark material is shared with several roadside objects. The indirect component accounts for the direction of the surface and for brighter ground when snow is present.

The approximations have limits. Vehicle headlights are still drawn from the six closest sources. Another vehicle can block a beam in reality, while these projected lights can overlap through a queue. The method has no photometric calibration. The two walker meshes and repeating shop imagery are apparent at close range.

## Measurements at the junction

The [study](../tools/cross-study.mjs) used the same archived v46 control sequence as [the preceding study](iteration-48.md), with both previous optical options on. Both controls reproduced 32 of 32 calibrated JPEGs. The older v48 side-lighting images also matched all 32 baseline camera hashes. The change affected all 28 night images and none of the four daylight images. Camera poses, depth, instance IDs, geometry and draw counts matched. All [64 installed camera JPEGs](../evidence/cross-49-confirm.json) matched the corresponding staged runs. Small differences up to four channel code values remain in some display repeats.

At tick 720 in the right camera, pedestrian 1003 covers 1,173 pixels. The [median luma](../evidence/cross-49-crops.json) increased from 16 to 62 on a 0–255 scale in snow and from 14 to 39 on a dry night. The snow image has 80 pixels at 8 or lower, down from 385. The daylight median stayed at 144.

The [crosswalk check](../evidence/cross-49-stripes.json) bins a fixed daylight patch into probable paint and road based on brightness. These are proxies. On dry pavement their night medians went from 75 and 68 to 214 and 71. In snow the earlier image showed dark stripes at 98 against a road at 224. The new image shows stripes at 229 against 224. Contrast is low in the snow-covered headlight beam.

## Did the lights flicker?

[Eleven samples](../evidence/cross-49-transition.json) advance the lamp query from tick 720 through 750 at three-tick intervals. The [test](../tools/cross-motion.mjs) isolates this change by holding the camera, vehicle poses and snow still, and also records a second sequence with everything moving. The fixed receiver preserves the same depth and identity for every pixel. Counting changes larger than eight luma codes between frames on the two queued cars gives [132 and 114 jumps before, zero on both after](../evidence/cross-49-changes.json). The largest change fell from 89 to 4. In the moving sequence the same pixels may show different parts of a car. The simple difference statistic showed little change there. A moving-camera improvement requires tracking actual surface points.

## REFe and compute

The [model study](../evidence/cross-49-plans.json) found a change from proposal 18 to 36 at one of eight actual straight commands in each engine, with a peak FP32 waypoint change of 0.655 m. Among extra hypothetical turns, the effect reached 6.212 m for a left command. Comparing precision on the new lighting, all eight straight proposals agreed and no exact control triples did. Two of 24 proposal IDs differed across the three commands. The [paired RTX 4060 study](../evidence/cross-cost-49.json) measured +0.80 and +1.05 ms per serial four-camera set and +0.625 and +0.25 ms per front display frame at two stationary poses. These small tests do not establish sustained performance.

A separate [synchronized night run](../evidence/night-cross-49.json) used FP16 + CUDA graph, four 960 × 512 C1 cameras and the planner at 10 Hz of simulation time. It covered the 101 m straight from Central Boulevard to Canal Passage. It crossed 0.518 m left of centre at 9.66 m/s with no logged contacts or emergency clamps. Replay reopened both clips, 419 states and 840 images. The 210 responses took a median 195.9 ms and p95 208.8 ms. None met 100 ms. The run took 69.048 s through save for 20.917 simulated seconds, or 0.303× real time. The images and commands diverged from v48 at the first tick. This is a separate drive, unsuitable as a controlled speed comparison.

## Reproduction

Use an isolated copy of 0.49.0 with the configured Python bridge, Chrome, FFmpeg and the archived v46 and v48 drives. The commands regenerate named files.

```text
node tools/cross-study.mjs --disk
node tools/cross-motion.mjs --disk
python -B tools/cross-pixels.py
python -B tools/cross-plans.py
node tools/cross-cost.mjs --disk
node tools/cross-film.mjs --disk
node tools/cross-study.mjs --disk --verify
node tools/trip-refe.mjs 0 7 410 --disk --revision=49 --cross-lights --side-streets --lens --snow-night --fast --engine=trt-graph --ticks=6
node tools/night-audit.mjs --cross
node tools/drive-cross.mjs
```

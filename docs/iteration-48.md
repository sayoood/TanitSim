# Night traffic on connecting streets

[Side by side at the junction](../evidence/TaniWorld-side-48.mp4) · [Recorded REFe drive](../evidence/TaniWorld-REFe-side.mp4) · [Car before](../evidence/side-48-base-queue-r.jpg) · [Car after](../evidence/side-48-local-queue-r.jpg)

**Weather & time → Vehicle reflections → Boulevard + side streets** extends night lighting beyond the two planes used to reflect the boulevard. Set **Headlight glare → Lens** to reproduce the study. Environment is still the default. New recordings store the choices for the entire session. Three valid reflection states round-trip through Replay. Import rejects inconsistent settings between frames or clips.

## Why this matters

A car in front of an illuminated shop appeared black. The [surface shader](../src/street-glass.js) now adds light from the sky, pavement and nearby lamp directions. It fades this approximation between 36 and 61 m from the boulevard centre. The geometry of the central façades would be incorrect on the side streets, so that reflection stays local. These are approximations without measured luminance or occlusion from other vehicles.

The [comparison film](../evidence/TaniWorld-side-48.mp4) follows the archived v46 control sequence through three 4-second passes, each sampled at 20 Hz. The first two use the calibrated right camera. The last uses a separate inspection camera. The [poses](../evidence/side-motion-48.json) match between columns. The optional Lens effect is on in both. The result is a paired visual experiment.

The [pixel test](../evidence/side-48-crops.json) uses right-camera columns 580 through 609 and rows 280 through 309. Every one of the 900 pixels belonged to car 300, stored as 301 in the instance map. Median JPEG luma rose from 1 to 21 in snow and 0 to 9 at night on dry pavement. The daytime median stayed at 25. The reviewer confirmed that the fainter lower panel still has 223 of 360 pixels at 8 or below on a dry night. Highlights on the window explain much of the improved contrast.

All [four passes](../tools/side-study.mjs) used identical observation packets, geometry counts and 64 depth and ID digests per pass. The independent reviewer verified 192 JPEGs and 96 saved maps across the four passes. All 32 camera JPEGs repeated in each control and reset. The display has small variations up to four code values. The new option changed 17 of 32 camera JPEGs, all on the rear or side cameras. All [64 installed camera JPEGs](../evidence/side-48-confirm.json) matched the corresponding staged results. No general determinism guarantee follows from these poses.

## Model sensitivity and cost

Both engines changed one of eight actual straight-command proposals at the snowy junction. The [native FP32 forecast](../evidence/side-48-plans.json) moved by up to 1.583 m. Comparing FP32 with TensorRT mixed precision under the new lighting, all eight straight proposal IDs matched, with a peak waypoint difference of 0.020 m and zero exact control triples. A hypothetical left command at the daylight pose differed by 5.384 m even though the lighting option did not change any camera image there. This is a separate precision issue.

At two held simulation poses, the [RTX 4060 timings](../evidence/side-cost-48.json) show median paired increases of 0.25 and 0.10 ms for all four cameras including serial JPEG encoding, and −0.008 and +0.042 ms per front display frame. The test used 24 alternating pairs at each pose and action after warm-up.

## Closed-loop drive

The separate [installed drive audit](../evidence/night-side-48.json) reconstructed 1,243 physics ticks, 208 predictions, 415 state rows and 832 JPEGs in three clips. The 101 m straight from Central Boulevard to Canal Passage crossed the arrival plane 0.865 m left of centre at 9.24 m/s with no logged contacts or emergency clamps. Arrival means a crossing at speed. Replay reopened all three clips. The 10 Hz synchronized FP16 + CUDA graph trial took 59.706 seconds through save for 20.717 simulated seconds, or 0.347× real time. Median response was 185.3 ms and p95 was 196 ms. No reply met 100 ms. Separate runs can have different GPU load and different images. The first front camera hash and control disagreement with v47 occurred at tick 66. This is not a controlled speed comparison.

The review identified a switch in the nearest eight lamps around tick 732. Pedestrians and stripes also receive too little light in this version. All 187 automated tests passed. The review retained 10/20 for realism.

## Reproduction

Use an isolated build 0.48.0 copy with the configured Python bridge, Chrome, FFmpeg and the archived v46 and v47 drives. These commands regenerate the named study files.

```text
node tools/side-study.mjs --disk
python -B tools/side-pixels.py
python -B tools/side-plans.py
node tools/side-cost.mjs --disk
node tools/side-film.mjs --disk
node tools/side-study.mjs --disk --verify
node tools/trip-refe.mjs 0 7 410 --disk --revision=48 --side-streets --lens --snow-night --fast --engine=trt-graph --ticks=6
node tools/night-audit.mjs --side
node tools/drive-side.mjs
```

# Orchard Circle and the REFe camera comparison

[Compare the eight matched views](orchard-compare.html) · [Daylight](../evidence/orchard103-installed-1110-day-new.jpg) · [Night](../evidence/orchard103-installed-1110-night-new.jpg) · [Four-camera recordings](../evidence/orchard103-installed.zip)

## What changed in 0.103.0

A front-camera frame at the third exit revealed a plain, apparently floating gable. The two residential arms now use 24 four-sided houses with wall openings, stone reveals, frames, shutters, foundations and window lighting. Four existing Stone Lane mesh families supply 7, 6, 6 and 5 instances respectively. Seventeen paths pass through gates and connect to the offset doorsteps. This change uses modeled geometry. The district still repeats trees and materials. No new SAM 3D scan was used.

The scenery revision is stored in each road recording. Legacy frames without the flag keep the previous buildings. A separate three-pass test in Chrome captured each pose with the old scene, the new scene and then the old scene again. All 32 restored JPEGs matched the first pass byte for byte. All 16 native REFe predictions matched between two runs, including their raw path, score and response hashes. These are local repeatability checks on one PC.

## How sensitive is REFe to scenery?

[Capture](../tools/estate103.mjs) · [Inference](../tools/estate103.py) · [Checks](../tools/review103.mjs) · [Response data](../evidence/orchard103-responses.json) · [Pilot comparison](../evidence/review103.json)

The Q4 route pilot drove from Orchard Circle to Mill Road. We held the pose, velocity, steering, navigation, weather and four calibrated camera settings constant within each pair. The two times were 14:12 and 21:30. Native FP32 REFe C1 chose a different candidate on three of the eight pairs. The largest path change at any waypoint was 3.156 m. The largest absolute control changes were 0.01552 steering, 0.05247 throttle and 0.00665 brake in normalized units.

For each observation we recomputed the pilot's next 20 rear-axle positions at 0.2 s intervals and compared them with the prediction in the same forward-left frame. Mean distance across all waypoints increased from 1.438 to 1.447 m. Mean distance at four seconds decreased from 3.663 to 3.652 m. These small averages hide changes in both directions. The pilot is one reference drive. The measurements do not establish that either set of predictions is safer.

| View | Lighting | Earlier endpoint gap | Current endpoint gap |
|---|---|---:|---:|
| Circle | Day | 4.05 m | 4.11 m |
| Circle | Night | 3.63 m | 3.50 m |
| Exit | Day | 1.18 m | 2.89 m |
| Exit | Night | 0.86 m | 1.29 m |
| Mill Road | Day | 9.30 m | 9.38 m |
| Mill Road | Night | 5.21 m | 4.17 m |
| Windmill | Day | 2.32 m | 2.00 m |
| Windmill | Night | 2.77 m | 1.87 m |

The largest remaining discrepancy on Mill Road was mainly longitudinal. The current model projected 38.09 m forward compared with 28.71 m for the pilot. At the daytime exit, an [offline command test](../tools/exit103.py) yielded endpoint gaps of 2.89 m for the route's left command, 5.93 m for straight and 8.64 m for right. At night the corresponding gaps were 1.29, 6.17 and 3.62 m. Straight was closer earlier on the circle. These [four observations](../evidence/exit103.json) are too few to tune the live command mapping. The simulator still supplies the original navigation command.

## Paired PC inference benchmark

The [earlier installed observations](../evidence/junction103-installed.zip) were recorded on build 0.102.0 before the scenery change. The pilot reached both destinations with zero contacts on its sampled drives. Museum Turn to Palm Promenade ended on tick 2317 and Orchard Circle to Mill Road on tick 2393. [Capture code](../tools/junctions103.mjs) sampled 20 poses on each route, including 16 left, 14 right, eight straight and two arrival commands across both routes. The model was tested offline. These are not REFe destination completions.

| RTX 4060 profile | Median | p95 | Under 100 ms |
|---|---:|---:|---:|
| Native FP32 | 1154.09 ms | 1167.94 ms | 0/40 |
| Experimental fused FP32 | 1072.52 ms | 1085.94 ms | 0/40 |
| TensorRT graph, mixed precision | 173.62 ms | 181.68 ms | 0/40 |

The [benchmark](../tools/turns103.py) rotates engine order after two warmup observations. It includes decoding and inference through control generation and GPU synchronization. Rendering and transport are excluded. Fused FP32 matched all 64 trajectories, six logits per trajectory and the returned response exactly on 40 observations. This is a sampled result. TensorRT selected the same candidate 40 times with 0.00895 m mean endpoint difference and 0.02401 m largest waypoint difference from native FP32. Full output equality and closed-loop equivalence remain unproven. Native FP32 stays the default. [Per-observation results and model hashes](../evidence/turns103.json)

## Validation

The installed application passed 406 JavaScript tests and the Gymnasium integration checks. The review script checked 224 JPEGs against their archives and verified the measurement pairs. The [comparison page checks](../evidence/viewer103-installed.json) cover eight views at two widths, the three divider presets and the arrow keys. The [desktop view](../evidence/viewer103-installed-1440.jpg) and [phone-width view](../evidence/viewer103-installed-390.jpg) were captured using desktop Chrome.

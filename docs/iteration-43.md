# Central Boulevard in autumn, at night and in snow

[Watch the matched drives](../evidence/TaniWorld-avenue-comparison.mp4) · [Watch the revised front view at full size](../evidence/TaniWorld-avenue-43.mp4) · [Watch the previous version](../evidence/TaniWorld-avenue-42.mp4)

The main visual change is how much of the road lies underneath the trees. The new canopy reaches farther over the lanes, shades parked cars and breaks up the direct sun on the pavement. The branch network remains visible through winter. Light poles and the plaques attached to them moved together to clear the new branches.

The films use the simulator pilot. Each shows four five-second sections with 20 browser renders per simulated second, sampled every third physics tick. The two versions use matching states, weather, camera and traffic. The images are from the front display camera. They are separate from the calibrated C1 inputs below. The video format and playback speed are independent of real-time inference performance.

| Matched view | Earlier version | Revised version |
| --- | --- | --- |
| Afternoon tree canopy | [Front](../evidence/avenue-42-canopy.jpg) | [Front](../evidence/avenue-43-canopy.jpg) |
| Sign visibility | [Autumn](../evidence/avenue-42-autumn.jpg) | [Autumn](../evidence/avenue-43-autumn.jpg) |
| Warm street lamps | [Night](../evidence/avenue-42-amber.jpg) | [Night](../evidence/avenue-43-amber.jpg) |
| Red signal | [Crossing](../evidence/avenue-42-crossing.jpg) | [Crossing](../evidence/avenue-43-crossing.jpg) |
| Snow on trees and roadway | [Winter](../evidence/avenue-42-winter.jpg) | [Winter](../evidence/avenue-43-winter.jpg) |

## Reproducing the view

Select **Central Boulevard** and **Front**, choose Balanced and the simulator pilot. For the canopy shot choose autumn, 15.8 h, a sun direction offset of 63°, cloud cover 0.32 and fog 0.13. The shot was taken 8.5 seconds after reset. The other presets and exact integration ticks are in the [camera study](../tools/avenue-study.mjs) and [motion capture](../tools/avenue-film.mjs). Earlier scenes remain in the recorded camera images. Reconstructing an older run in today's 3D world can show the new trees.

## How the geometry changed

The Barcelona driving references show spreading trees that form an arch, dappled sun and scattered fallen leaves. The night references show warm lamps, dark upper façades and visible halos. The winter references show persistent trunks, twigs and compacted wheel paths. I used these as visual references for original geometry and lighting. No footage was placed on the road or used as a background. The [Royal Horticultural Society's London plane description](https://www.rhs.org.uk/plants/96764/platanus-%C3%97-hispanica/details) informed bark, foliage and scale. The models are approximations of urban plane trees.

The [tree generator](../src/plane-trees.js) builds three repeatable forms. Each carries ten main limbs, tapered forks, 120 bent foliage patches and a mesh of 5,768 woody triangles. Compact forms occupy the sign and corner bays. The [grove renderer](../src/orchard.js) transports a local frame along the woody branches. Wind deforms foliage and seasonal shedding affects both the visible and shadow geometry. A separate [ground layer](../src/leaf-fall.js) places curled leaves in the parking channel, with sparse groups between the wheel paths. They are static and disappear in heavy snow. Street lamps have revised halos. The approach-facing halo on each illuminated signal follows the signal phase and does not write depth.

The first version had nine lamp heads intersecting wood, plus eight trees overlapping building volumes. The [independent clearance audit](../tools/avenue-clearance.mjs) checks the selected lamp stations against a search at 0.25 m intervals. Moving the 34 assemblies and trimming the corner trees cleared all tested static tree intersections. The [results](../evidence/avenue-clearance-trial.json) cover 375,610 indexed triangles on 62 trees. At rest the lowest woody geometry over the traffic lanes was 5.53 m and over the wider strip including parking it was 4.69 m. The audit includes 20 cm padding around tested lamp and main signal volumes. It excludes branch motion, small façade features, side-road signal geometry, sight lines and moving objects. It does not certify collision avoidance or visibility.

## Rendering cost

The [earlier](../evidence/avenue-42.json) and [revised](../evidence/avenue-43.json) captures use 1600 × 900 Balanced on the RTX 4060. Each measurement warms up for 30 frames, then runs 32 batches of six frames with one pixel readback per batch. These are short, uncapped front-view rendering measurements without a stack. Batch p95 is the nearest-rank 95th percentile of the 32 averages in ms per frame. Part of the revised measurement overlapped the CPU regression suite. Treat these numbers as observations under differing machine load.

| View | Earlier frames/s | Revised frames/s | Earlier batch p95 | Revised batch p95 |
| --- | ---: | ---: | ---: | ---: |
| Autumn | 101.5 | 79.1 | 11.40 | 16.02 |
| Clear | 105.9 | 102.4 | 10.43 | 13.33 |
| Night | 108.4 | 101.6 | 10.45 | 11.83 |
| Snow | 104.3 | 102.5 | 10.82 | 11.20 |

A [second baseline](../evidence/avenue-42-repeat.json) and [second revised run](../evidence/avenue-43-repeat.json) ran without the suite. Each version had a full warm sweep, a forward sweep and another in reverse. Rates below use all 384 measured frames per condition divided by combined elapsed time. The v43 tab ran first. Variation across two passes is substantial, including a 92–111 fps spread on the revised clear scene. The increase at night falls within run-to-run uncertainty.

| View | Earlier frames/s | Revised frames/s | Change |
| --- | ---: | ---: | ---: |
| Autumn | 101.62 | 94.92 | −6.6% |
| Clear | 105.80 | 100.54 | −5.0% |
| Night | 96.06 | 101.48 | +5.6% |
| Snow | 94.63 | 95.65 | +1.1% |

At the first autumn pose the reported triangle count rose from 2,891,087 to 3,113,665 and draw calls rose from 782 to 794. The texture counts matched for each of the 12 views. More geometry has a cost. Repeated façades and cars, angular branch tips, the distant horizon, snow on roofs and pedestrian variety remain visible limits.


## Sensitivity of the driving model

The [calibrated image study](../tools/avenue-sensor.mjs) captured the same ten simulator-pilot states in each version using four 960 × 512 C1 cameras. It then repeated the revised version in a fresh browser. The [earlier](../evidence/avenue-sensor-42.json), [revised](../evidence/avenue-sensor-43.json) and [repeat](../evidence/avenue-sensor-trial.json) observation packets match in time, weather, calibration, pose, velocity, navigation and tire history. Only the JPEGs were supplied separately. The ten observations contain eight distinct poses, since three weather conditions share tick 96. The [PC model test](../tools/avenue-plans.py) evaluated native FP32 and TensorRT FP16 vision with the FP32 planner. It supplied the recorded command and two alternatives to each observation.

- All 40 revised JPEGs matched the repeat. Native produced 30 identical raw outputs on the repeat. Every revised JPEG differed from the earlier scene.
- On the ten recorded Straight commands, changing the scene changed the native proposal ID three times. The maximum separation between corresponding planar waypoints reached 1.322 m at Market. At the final waypoint about 1.320 m of that change was longitudinal and 0.069 m lateral. The very small steering demand changed sign there. Braking changed from 10.34% to 8.79%.
- Including the 20 alternative commands, the scene change affected 11 of 30 native proposal IDs. An alternative Left at the night crossing changed from 1.73% throttle to 5.68% braking, with a maximum planar difference of 4.988 m. That alternative was never applied to the vehicle. Neither comparison establishes which path is better.
- On identical revised observations the mixed and native engines agreed on 30 of 30 indices and **zero** exact control triples. The largest observed waypoint shift was 23.4 mm. The [full results](../evidence/avenue-sensor-plans-43.json) contain every trajectory and engine digest. Other datasets have shown larger errors, including the [roundabout review](iteration-37.md). These samples cannot demonstrate zero loss.

To inspect the difference directly, compare the [earlier Market camera](../evidence/avenue-sensor-42-market.jpg) with the [revised Market camera](../evidence/avenue-sensor-43-market.jpg), or the [earlier night view](../evidence/avenue-sensor-42-avenue.jpg) with the [revised view](../evidence/avenue-sensor-43-avenue.jpg). The sensor tests are open-loop image comparisons. The driver in the videos is the built-in pilot.

The [geometry tests](../tests/avenue.test.mjs) check connected limbs, mesh budgets, repeatability, leaf placement, season switching and the spacing of lights. All 181 regression tests passed. The --before option in the study, film and sensor tools uses the previous world, orchard and lighting modules. [The archived modules](../tools/avenue-modules.json) now include both sets, with SHA-256 checks in the [Playwright loader](../tools/avenue-reference.mjs). These are partial snapshots of the changed modules. To reproduce the complete simulation use the matching v43 source for the other dependencies.


## Four-camera capture cost

The first 16-sample serial measurements showed 40.85 ms per bundle on the earlier scene and 69.8 and 72.2 ms in the revised scene. To check load sensitivity I repeated the test in separate fresh tabs in the order v42, v43, v43, v42. Each tab first captured the ten camera observations and checked against the archive. All 160 comparisons matched byte for byte. Then it ran 16 warm-up bundles followed by 48 timed bundles. Each updated the view at tick 96 in default summer weather and encoded the four C1 cameras to JPEG at quality 0.92. The last still before timing was a night view. Timings use default weather, excluding the bridge and model.

| Series | Median per bundle | p95 |
| --- | ---: | ---: |
| [Earlier, first](../evidence/avenue-sensor-42-cost1.json) | 58.40 ms | 62.0 ms |
| [Revised, second](../evidence/avenue-sensor-43-cost1.json) | 62.35 ms | 67.5 ms |
| [Revised, third](../evidence/avenue-sensor-43-cost2.json) | 64.60 ms | 69.3 ms |
| [Earlier, last](../evidence/avenue-sensor-42-cost2.json) | 61.75 ms | 66.0 ms |

The pooled medians were 59.85 and 63.35 ms, a 5.85% increase. Pooled p95 rose from 64.9 to 67.7 ms. The initial 71–77% difference did not reproduce. These are repeated measurements at one pose. A driving workload may vary with location, weather, the encoder and contention with inference. Reproduce each row with `node tools/avenue-sensor.mjs --disk --cost=1` or `--cost=2` and add `--before` for the older version. The tools use Playwright Core and local Chrome.

## Assessment

The independent review still puts visual fidelity at 10/20 and the cumulative project at 80/100. The front-view differences are visible. A convincing real-world match, sustained four-camera performance with the full planner and driving safety remain open. The next winter pass focuses on snow-covered vehicles and street furniture.


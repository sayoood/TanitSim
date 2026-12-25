# How road appearance changes the Orchard turn

**Both fresh TensorRT drives hit a curb.** Original reached the exit splitter after 89.22 m. Curve wear hit the inside curb after 74.67 m. All 138 requests received right-turn instructions. No simulator driver intervened. These are two individual trajectories. They demonstrate sensitivity to the camera inputs and cannot establish how either surface affects the collision rate.

[Watch both drives](../evidence/TaniWorld-Orchard-surfaces.mp4) · [See the surface setting](../evidence/surface-control-41.jpg) · [Compare the snowy approach before](../evidence/surface-40-winter.jpg) and [after](../evidence/surface-41-winter.jpg) · [See the exit](../evidence/surface-41-snow.jpg)

## Driving or reproducing a scene

Use **Weather & time → Orchard surfaces** before starting. **Curve wear** is the default in a new browser session. **Original** retains the old surface treatment. Weather presets preserve your choice. The setting locks while recording or driving a route. Each new clip stores the setting in its header and each weather sample. Replay checks for a consistent setting within and across clips. Older clips without the field select Original. Archived JPEGs remain the primary record of the camera inputs.

For these runs I selected **Cameras → C1 · Calibrated**, opened **Navigator**, chose **Orchard Circle → Cider Lane**, **REFe · synchronized**, **FP16 + CUDA graph**, **Fast capture**, a 2.5 Hz planner and a recording limit of 1 GiB. Both used Curve preview traffic, four 960 × 512 cameras at 10 Hz, 20 Hz state samples and 60 Hz physics. The planning period was 400 ms in simulation time. The videos use the front camera on the simulation clock and hold the final captured image after each trip ends. The chart and driving values sample the most recent decision. The last Original image was captured four physics ticks before impact.

| Measurement | [Original](../evidence/REFe-nav-original41-2-11-trt-graph-fast-ticks24.json) | [Curve wear](../evidence/REFe-nav-curve41-2-11-trt-graph-fast-ticks24.json) |
| --- | ---: | ---: |
| Simulated seconds / wall seconds through save | 31.17 / 27.11 | 23.90 / 22.13 |
| Planner replies / camera JPEGs | 78 / 1,248 | 60 / 960 |
| Reply median / p95 in ms, using sorted index floor(q × count) | 196.3 / 207.6 | 198.4 / 213.2 |
| Replies within 100 ms | 0 | 0 |
| Contact tick | 1870 | 1434 |
| Abrupt traffic corrections | 0 | 0 |

Only the startup reply exceeded 400 ms in each run. Both short runs averaged above real time through recording at this reduced decision rate. The two drives differed in throttle and steering on the first observation. Their first different proposal IDs occurred at tick 432. The [mesh check](../evidence/surface-mesh-41.json) found no intersection at either previous pose. In the attempted poses one mechanical triangle intersected the splitter and three tire sidewall triangles intersected the inner curb. The check uses discrete poses. [Original replay audit](../evidence/turn-2-11-24-original41.json) and [Curve wear audit](../evidence/turn-2-11-24-curve41.json) include the seven ZIP names and hashes. All 1,103 state samples reopened. Reintegrating the controls reproduced the recorded positions within a micrometre.

## Material design

The [shader](../src/round-wear.js) uses the circle radius, tangent arcs and splitter taper in metres to place persistent wear. Its wear mask remains fixed in the world. Fine dry detail fades with distance. It uses existing photographed asphalt, repair and concrete maps. In snow the surface combines curved compaction with six seconds of actual tire positions. Snow also settles on the concrete, gravel, shrubs and nearby meadow. Tire marks and deposits are visual approximations. The splitter wear approximation is separate from the physical contact hull. The user’s winter driving examples guided the contrast between dark ruts and snowy shoulders. Repeated vegetation, clean roofs in winter and bright rain streaks still limit realism.

## Matched model inputs

The [camera study](../tools/surface-study.mjs) reproduced six positions of a previous native run with its original traffic settings. Ten observations include dry, snow, wet and night variants, with sensor optics reset at each pose and 61 tire-history rows for each snow example. It exercises synchronous browser JPEG output at quality 0.92. The [native and mixed comparisons](../evidence/surface-plans-41.json) evaluated Right and two alternate commands on each observation. The camera images for one observation were shared across three commands. The closed-loop tests above are independent runs.

- The [original](../evidence/surface-40.json) and [repeat](../evidence/surface-trial.json) produced 40 identical JPEG pairs and 30 identical raw model results per engine. One of 40 [revised](../evidence/surface-41.json) JPEGs matched Original. Comparing the final selector to [separate shader builds](../evidence/surface-shader-41.json) gave 119 of 120 identical JPEGs. The revised rear view at the yield pose differed.
- Native FP32 changed proposal ID in five of ten Right cases and 12 of 30 overall when the materials changed. At the wet exit the largest horizontal change at a matching waypoint was 3.788 m. These comparisons measure differences between predictions. They provide no reference for which path is correct.
- With Curve wear, mixed precision matched all 30 native proposal IDs and zero control triples exactly. The largest horizontal path change reached 0.166 m. With Original, 29 of 30 proposal IDs matched, again with zero exact controls. A different surface or pose can expose a different precision mismatch.
- On the RTX 4060, the median for scene update plus four synchronous JPEGs over 16 warm static cycles was 34.6 ms with Curve wear. Original measured 33.45 and 40.7 ms in two runs. All reported 253 textures, 719 geometries and no WebGL errors. These short measurements cannot establish a speed gain or bound GPU memory.

The [selector check](../evidence/surface-control-41.json) tested both settings through capture, archive and reverse seeks. All 169 tests passed, including [a geometric check](../tests/round-wear.test.mjs) over 12 entry and exit combinations and malformed archive checks. To repeat the comparisons, use the [capture harness](../tools/surface-study.mjs) with --before, no flag and --trial, followed by [the local model comparison](../tools/surface-plans.py). The [drive runner](../tools/trip-refe.mjs) supports --original. The [video tool](../tools/review-film.mjs) and [mesh tool](../tools/review-triangles.mjs) accept --surfaces with their normal turn inputs. The local C1 model and engines remain private to this PC.


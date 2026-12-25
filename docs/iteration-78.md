# 78 · Stone Lane and the Q4 crossing

[Watch the keyboard test](../evidence/TaniWorld-keys78.mp4) · [Compare the scenery](../evidence/TaniWorld-courts78.mp4) · [Compare two live REFe runs](../evidence/TaniWorld-stone78.mp4) · [Review measurements](../evidence/review78.json)

## The keyboard turn

Chrome delivered real keyboard events to the installed Q4 with normal traffic. The [stop on the crossing](../evidence/key78-installed-standing72-8340.jpg) reproduces the reported time and approximate pose. At 02:19 the trip read 53.33 m and the car was stationary in Drive. Holding W and steering right with D gave 33.08 m of travel in four seconds with zero contacts. On a tighter turn, a real tire contact was followed by 2.12 m in reverse, braking to rest and a return to Drive. All 355 [samples](../evidence/key78-installed.json) matched the prior references. The exact original key timing is unknown. The [earlier reports](iteration-72.md) explain the overhang and [steering recovery](iteration-73.md). A broader test subsequently exposed another tight angle, covered in study 79.

## What changed in the village

Select Stone Lane. The approximately 1.14 km stretch includes 89 homes and 89 entrances. Four house designs use real window and door openings, inset glass, stone reveals, shutters, flues, overhanging pitched roofs and downpipes. Three portal styles include [iron](../evidence/courts78-installed-gate0.jpg), [green timber](../evidence/courts78-installed-gate1.jpg) and [braced oak](../evidence/courts78-installed-gate2.jpg). Address plates are unique. The stonework bends into the piers using 1,460 wall sections, with 145 patches of folded ivy leaves. Lighting varies by property and pane. Inspect the same location in [rain](../evidence/courts78-installed-sky1.jpg), [snow](../evidence/courts78-installed-sky2.jpg) and [at night](../evidence/courts78-installed-sky3.jpg). The close-ups use a separate inspection camera.

[Design references, generated materials and prompts](materials-78.md) describe the source choices. The driveway aprons are visual features outside the road edge. Gates remain closed and the driveable surface and collision bounds are unchanged. Repetition in the four house designs, aggregated gravel and simplified room lighting remain visible. No real-world sensor equivalence has been demonstrated.

## Matched camera comparison

The [capture tool](../tools/courts78.mjs) applied recorded controls from [study 77](iteration-77.md) to reconstruct 301 poses across 151.94 m. It reset optics at each sample and measured the update, four calibrated 960 × 512 images and JPEG capture after four warm-up calls. The browser used Chrome and ANGLE on the local RTX 4060. The comparison video switches between front and right cameras. Playback time follows the simulation clock.

| Per set of four images | [0.76](../evidence/courts78-original.json) | [0.78 staging](../evidence/courts78-stage.json) | [0.78 installed](../evidence/courts78-installed.json) |
|---|---:|---:|---:|
| Median wall time | 32.5 ms | 31.5 ms | 30.0 ms |
| 95th percentile | 51.5 ms | 49.4 ms | 33.5 ms |
| Median submitted triangles | 6,682,174 | 3,204,530 | 3,204,530 |
| Median draw calls | 827 | 896 | 896 |
| Median resident geometries | 705 | 737 | 737 |
| Median texture count | 217 | 214 | 214 |

The browser counters include shadow passes. Batching by 120 m section and retiring dense hedge meshes from the current view cut submitted triangles by 52%. Draw calls grew by 8%. The new meshes have 9,759,644 bytes of vertex and index arrays before instancing and textures. Legacy geometry remains available for replay. These are counts and sampled timings. Full VRAM use and sustained real-time performance remain unverified. Run-to-run variance is visible at p95.

All 1,204 installed JPEGs matched staging. All 36 legacy probes matched the original render after restoring the old farm tree scale. The original render matched 1,203 of 1,204 JPEGs from the actual study 77 drive. The exception was front sample 276. Retain the recorded images for exact input comparisons.

## Closed-loop results

Two new runs used [the existing test harness](../tools/run77.mjs), seed 42, Q4, the small C1 TensorRT engine with mixed FP16 and FP32, and synchronized steps at 10 Hz simulation time. They ran on the same local 0.78 source subsequently checked on G. The experiment stops on contact. The [independent replay](../tools/review77.mjs) reconstructed controls, all 64 proposals per request, motion and sensor hashes. The terminal impact sample has four more saved images and no new REFe request. Its [front frame](../evidence/stone78-direct-impact.jpg) is held to the end of the video.

| Metric | [Unassisted](../evidence/stone78-direct-review.json) | [Route assisted](../evidence/stone78-corridor-review.json) |
|---|---:|---:|
| Simulated seconds | 25.90 | 30.00 |
| Distance | 16.94 m | 173.72 m |
| Smallest signed body margin | −0.675 m | +0.321 m |
| Decisions | 259 | 301 |
| Path re-selections | 0 | 166 |
| Steering corrections | 0 | 167 |
| Contacts / traffic clamps | 1 / 1 | 0 / 0 |
| Median inference | 170.73 ms | 169.70 ms |
| Request median / p95 | 181.3 / 191.3 ms | 180.3 / 186.2 ms |
| Requests below 100 ms | 0 | 0 |

The unassisted car crossed the implied centre line at tick 880 and hit oncoming car 11 at tick 1554. On 0.76 it had crossed earlier and travelled 19.94 m without impact. Neither test passed. The new contact is a regression on this seed. The assisted run passed the 100 m lane test using route geometry, path ranking, acceleration preview and steering correction. It fell short of completing the route and cannot establish unassisted capability. Both trials were slower than real time. There was no new native FP32 comparison and no remote compute use.

The [unassisted manifest](../evidence/stone78-direct.json) and [assisted manifest](../evidence/stone78-corridor.json) list all seven ZIPs in recording order. Use Replay with all parts of one run. Recheck with `node tools/review77.mjs stone78-direct stone78-corridor` and `node tools/review78.mjs`. All 306 Node tests passed on staging and on the G installation, including [five geometry and recording tests](../tests/courts78.test.mjs). These automated reviews do not constitute human or automotive validation.

# TaniWorld · Palm Promenade

[Watch the 47-second drive](../evidence/TaniWorld-promenade.mp4) · [Shot settings](../evidence/promenade-timeline.json) · [Raw pinhole views](../evidence/promenade.jpg)

The new link joins Market to the north intersection 186 m along Central Boulevard. Its centerline adds 1,308.77 m to the 4,941.6 m road loop. It has two through lanes per direction, a tapered median and two curb lanes for transit. The right turn from Market is available to drivers approaching from the south. The other end returns to the northbound main road. Enter from the north junction to travel the opposite way and rejoin at Market. Additional streets used by crossing traffic have limited extents.

## What to try

| Start | Scenario |
| --- | --- |
| Museum Turn | Approach the signal in the outer lane, wait for clearance and turn into the boulevard |
| Palm Promenade | Begin beside a planted median, follow the bus through the pedestrian gallery and continue through both bends |
| North Gate | Travel the reverse itinerary and return to Market |
| Canal Passage | Compare a very different urban scene with the [native REFe cyclist encounter](iteration-03.md) |

Use the route pilot to follow the selected itinerary. It reads actor states. Driver inputs and the external planner control their own trajectories. The entry and exit paths are a limited set of authored maneuvers. General route planning, lane choice, arbitrary turns, full road-rule enforcement and vehicle damage remain open.

## Geometry and behavior

The local coordinate u runs along two 476 m straights, two quarter-circles of radius 69 m and a 140 m connecting straight. For a lane offset l, centers follow a radius of 69 + l on bends. In a taper, lane length per unit u is the square root of the squared longitudinal scale plus the squared lateral derivative. Traffic and walkers account for the difference between lane and centerline distances. Motor vehicle headings include the taper tangent. Local inversion uses projection on straights and atan2 on the circular sections.

Frames retain world position (x, z) and heading h in radians clockwise from north. On the link use u and lateral for progress, with lateral increasing to the right for the Market-to-north direction. The link's s and d fields are the projection onto the parallel city coordinate axes. Do not treat them as distance traveled. The camera bridge consumes the navigation command for the active direction. Projected ground truth uses the bus dimensions 2.53 × 3.18 × 10.83 m, including the main body. Decorative lamp and wheel trim may extend slightly beyond the nominal box.

Both buses accelerate toward three stops and dwell for about eight seconds before continuing. Each finally holds at a terminal clear of the main driving lanes. Passenger boarding, extended route schedules and live public transit are outside this model. Cars use the approach signals, leader speed and clearance between actors. A stopped car on approach can hold a queue. The controller checks for people on the crossing before releasing an approach. Vehicles leave through the western portals and are recycled with new track identifiers.

The reviewer reproduced a release decision carrying into a second junction, which could stop a car from 9.53 m/s in one 60 Hz tick. The link now clears the earlier decision. Other fixes cover a pedestrian overlap at seed 47, a bus born beyond its stop, walkway curvature, a signal shaft in a lane, the return itinerary and a misleading navigation destination. The initial wider pedestrian conflict check also held cars beside waiting pedestrians indefinitely. The new logic distinguishes active crossing from standing clear.

### Results

The [link traffic suite](../evidence/link-traffic.json) drove all three starts for 188 simulated seconds each with default settings and with two crowded seeds. The three starts rejoined the main road by 148.67 s. The nine runs totaled 1,442 side-road passes. The harness counted zero reported ego contacts, vehicle or pedestrian overlaps, tested red crossings and car decelerations over 7.21 m/s². Maximum observed car deceleration was 7.2 m/s². In steady link sections at least 75 m from each junction, maximum pilot center deviation from the target lane was 0.235 m. Bus centers stopped within 0.05 m of the first scheduled station. The initial check counted 1,427 passes. A final correction kept sidewalk agents outside the live street at creation, which restored traffic during the first signal cycle at Market. All 19 regression tests then passed. The reviewer also checked 500 pedestrian seeds for each of two new starts after the fix.

The checks sample at 60 Hz. The line metrics use the actor center. Vehicle contacts use horizontal oriented bounds. The tests do not guarantee swept-volume clearance, collision coverage for all props, correct priority under every traffic arrangement or human-like interactions. Dense traffic can still queue. The through-lane pilot generally sees similar clear paths in all three density trials. The similar distances across seeds should not be read as evidence of diverse model behavior.

## Appearance

The private reference reel provided examples of a palm-lined median, bridge, low planting, studs, dark bands on bollards, large facades and a bus obscuring the road. TaniWorld uses original geometry and separate [licensed or generated materials](assets.md). The scenery includes taper markings, street drains, transit shelters, storefront podiums, a glass tower shader, two pedestrian galleries and viaduct approaches. Palm crowns use 52 curved fronds and an alpha mask of individual leaflets, with deformation driven by wind. Clusters of cutout foliage and modeled trunks reduce geometry load. The low planting replacement cut the first stationary front view from about 1.61 million to 0.91 million submitted triangles during development.

[Appearance statistics](../evidence/appearance.json) compare two decoded reference frames with three different synthetic shots. The analysis scales both to 810 × 384 pixels and excludes the reference camera label and central route overlay in both sets. It computes a weighted 8-bit RGB luma and the Euclidean magnitude of horizontal and vertical differences. The lower-left patch covers x = 157…315 and y = 297…383. The user footage stays outside the distributed project.

| Set | Mean luma | Mean gradient | Lower road patch gradient |
| --- | ---: | ---: | ---: |
| Real footage at 7 and 105 s | 124.2–124.6 | 7.5–8.8 | 1.5–2.1 |
| Three rendered pinhole views | 95.9–102.7 | 16.2–17.7 | 12.7–15.6 |

A first material adjustment reduced road patch gradients from [14.4–17.9](../evidence/appearance-first.json) while preserving the original camera geometry. The synthetic frames still have darker shadow detail, greater saturation, much sharper local gradients, repetitive windows and weaker atmosphere. Codec, illumination, viewing angles and image processing differ. These diagnostics do not isolate sensor accuracy. A calibrated lens response and held-out comparisons remain priorities. The corridor references are design inspiration. The result is a fictional location.


The diagnostic camera views use 1,248 × 592 pixels, zero pitch and respective horizontal fields of view of 71°, 92° and 65°. They are independent of the capture speed test and the trained C1 camera rig. After review a thin strip of asphalt closed a visible gap at Market where the previous two-metre parking tiles stopped 1.10 m short of the crossing. Signal poles were moved and opposite-side heads added for the narrow front camera.

## Recording and rendering speed

The camera recorder now budgets each frame's UTF-8 metadata and ZIP entry overhead along with completed JPEGs and conservative backlog reservations. The dense test produced about 36 kB per state row, enough to exceed the archive limit despite staying below the old image-only cap. The single-clip limit now applies to the combined estimate. Four small pre-rendered directions at scene load prepare the local textures and shaders before timing starts. This trades startup work for fewer stalls on the first recording tick.

| Trial | Display FPS | Sim / wall | p95 frame | Maximum | Scheduled / saved |
| --- | ---: | ---: | ---: | ---: | ---: |
| [First 28 s](../evidence/continuous-zone8-28.json) | 59.31 | 0.9963 | 27.6 ms | 335.1 ms | 1,680 / 1,680 |
| [29 s with preparation](../evidence/continuous-zone8-29.json) | 59.90 | 0.9995 | 26.2 ms | 39.2 ms | 1,746 / 1,746 |
| [95 s with preparation](../evidence/continuous-zone8-95.json) | 59.87 | 0.9999 | 25.8 ms | 147.4 ms | 5,706 / 5,706 |

All three used an RTX 4060, Chrome with hardware acceleration, Balanced at 1,280 × 720, six pinhole cameras at 960 × 512 and 10 Hz each, daylight and route control from Palm Promenade. The last trial includes a first observation at time zero. It recorded 897,780,109 bytes in 14 contiguous parts. One display frame exceeded 50 ms. Browser main-thread JS heap sampled at 106, 188 and 105 MiB for initial, maximum and final points. Worker, driver and GPU memory were outside this measurement. Different warm caches and workload variation limit direct attribution of differences between tests. Real-time results exclude the neural planner.

[Replay regression](../evidence/review.json) loaded a fresh archive of 186 JPEGs. At ten seeks the 60 tested payloads had matching SHA-256 digests with matching states. The [rotation fixture](../evidence/rotation-fixture.json) verified that a late response stayed in the correct part. Source-tick controls were checked with a local fixture. The previous native REFe tests are the model evidence. The new road and camera views have no native REFe pass claim.

## Independent review

The reviewer retained **80 / 100**. Internal sensors, replay and the established bridge carry forward their prior scores. The measured operating point passed the speed checks. Visual fidelity and traffic each remain at half credit on the coarse rubric. Repeated architecture, sharp road contrast, lighting, intersection semantics and route diversity remain visible gaps. This is a research simulator with a limited validation set. The result cannot establish equivalence to real camera data or automotive qualification.


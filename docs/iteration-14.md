# Shopping streets and pedestrian clearance

[See the street film](../evidence/TaniWorld-frontage.mp4) · [Compare four views](../evidence/street-pairs.jpg) · [Inspect all 15 poses](../evidence/street-pairs.json)

## Field of view

The first right turn used to reveal unoccupied paving and blank tower sides. In the paired images the earlier frame is on the left. The forward approach, right side, pharmacy and evening views use identical simulation ticks, ego transforms, pinhole parameters and weather within each pair. The comparison tests scene coverage. A pleasing view gives no statistical evidence of realism for a driving network.

Street references from [Lyon](https://leprogres.shorthandstories.com/lyonruedemarseille/index.html) informed the lower plaster blocks, shutters, tile fronts, signs and variation in ground-floor commerce. The bake contains image-generated detail. Thin extrusions create sill, railing, fascia, flue and pipe parallax. Each profile supplies an irregular window grid for night emission. Projecting pharmacy signs use opaque geometry on both faces. The central skyline uses separate window bays for room illumination. The new buildings are instanced by street section. A clearance test uses tower half-width to exclude distant masses that previously intersected the pavement.

New slatted benches use a [1.80 m wide, 44 cm seat-height reference](https://www.discount-collectivite.com/banc-public/4998-banc-de-ville-le-lyonnais.html). The [1.50 m tree grate](https://www.bpurbain.fr/nos-produits/mobilier-urbain-acier/grille-d-arbre/) surrounds a 50 cm opening. Placement excludes bollards where they would intersect the tree pits, hydrants, light poles and seats. These are visual assets, outside the traffic collision solver.

## Moving agents

Twenty additional sidewalk actors run by default. Change the count from 0 to 36 with **Traffic → Shopping streets**. Seeded stops, bounded acceleration, measured path length and a 3.1 rad/s turn limit drive short shopping trips and pauses at windows. The local walking band follows the actual widening carriageway. The six sidewalk rows distribute distinct stable IDs. Two source scans share a vertex deformation model with their shadow passes. A color mask varies the coats. The simulator still needs more body shapes, stride models and interaction with doors and other people.

The first review found two pedestrian paths that cut the corner buildings. The new starting boundary is farther east at x = 32.148 m. In an independent 25-second follow-up, all 36 walkers remained disjoint. The measured minimum center spacing was 2.088 m. The reviewer used a conservative 0.535 m person radius to estimate clearance to furniture. The smallest measured remainder was 0.126 m at a grate. The main boulevard paths were also shifted away from tree trunks. Ground level recorded for each pedestrian now distinguishes corner paving from road-level zebra crossings. Each replay frame carries the pose, height, speed, stride and paused state. The geometry tests cover the rate limits and inspect spacing over 1,950 fixed steps.

## Measurements
| RTX 4060, Chrome 158, 1280 × 720 Balanced | [First run](../evidence/continuous-optics-zone9-96.json) | [After warm-up changes](../evidence/continuous-optics-zone9-97.json) |
| --- | ---: | ---: |
| Simulated seconds | 96 | 97 |
| Optical JPEGs with matching clock | 5,766 / 5,766 | 5,826 / 5,826 |
| Real-time factor | 0.99976 | 0.99980 |
| Display fps | 59.71 | 59.07 |
| Frame interval p95 | 34.1 ms | 35.8 ms |
| Worst interval | 184.3 ms | 86.0 ms |
| Intervals over 50 ms | 4 | 11 |
| Main thread sampled JS heap peak | 223 MiB | 219 MiB |

Six optical cameras captured 960 × 512 images at 10 Hz under Route pilot from Museum Turn. The application opens each segment and verifies path schedules. The heap measure omits the graphics driver, workers and video memory. No camera planner ran concurrently. This is a throughput result. The initial outlier disappeared after loading both character materials and starting the three JPEG workers during warm-up, but the count of shorter stalls increased. These single runs include other changes to pedestrian placement and clothing. They do not isolate the effect of worker warm-up. The final change to the background tower shader came after the second run. The deterministic film uses 30 frames per simulated second, separately from both runs.

Reproduce with `node tools/continuous.mjs 97 9 --lens` and `node tools/evidence.mjs --frontage`. The latter captures eight direct browser segments. Generate stills using `node tools/streets.mjs NAME` in each version and compare the two prefixes with `node tools/street-pairs.mjs BEFORE AFTER` in one directory. The old build requires a copy of the inspection script.

Remaining issues include repeated interiors without view-dependent depth, a limited number of pedestrian models, scripted footpath travel, simple tower silhouettes and a screened cross-street endpoint. There is no validated photometric or real-world domain match.
The final build passed 75 automated tests. Both legacy checks still agree with the stored trajectories. The wheel archive covers 586 inputs and 196 observed states. The native curb replay covers 345 decisions, 691 recorded states and 49,752 traffic poses, with the original contact at tick 1519. The 51-second, 1600 × 900 AVC movie contains 1,530 frames, verified with ffprobe.

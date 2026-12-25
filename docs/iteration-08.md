# 08 · Driving through Orchard Circle

The previous junction showed roads that the car could not take and could let a bumper overlap the central island. All four arms are now physically connected. The [57-second drive](../evidence/TaniWorld-circle.mp4) visits two new side roads and returns to a live junction. A [15.1 s recording](../evidence/TaniWorld-yield.zip) lets you inspect the return from Mill Road in six synchronized cameras. Select Replay, load the ZIP, select CAM_F0, and open Analysis. Seek to 6.95 s to see the car stopped as vehicle 19 passes from the left.

![Mill Road replay](../evidence/yield-replay.jpg)

## Geometry and driving

I used the [Souzy roundabout photographs](https://www.sotrec.fr/references/amenagement-dun-giratoire-entre-rd389-rd489-rd4-souzy/) as a visual reference for splitter islands, roadside planting, signage and changes in surface. The [Cerema guide on accommodating buses](https://doc.cerema.fr/digitalCollection/DigitalCollectionAttachmentDownloadHandler.ashx?documentId=18650&parentDocumentId=16357&skipCopyright=true&skipWatermark=true#page=16) provides context for the 7.77 m annular width. The geometry is fictional. It has not been checked for compliance with design standards or articulated vehicle swept paths.

The center is at x = 0, z = −546 m. The planted island has radius 12.46 m and the outer edge is at 20.23 m. The circular lane runs counterclockwise at radius R = 16.48 m. Lane centers on the approaches are offset laterally by d = 1.85 m. Each entry and exit follows a circular turn of radius r = 15.4 m. If α = asin((r + d)/(R + r)), the length between the start of the approach curve and the end of exit n is

    2r(π/2 − α) + R(nπ/2 − 2α)

This construction preserves position, tangent and arc length at the joins. Curvature still changes abruptly. Steering rate limits smooth the simulated car's response. Cider Lane takes the first exit, Orchard Circle the second, and Mill Road the third. The two side roads end in smaller return loops centered 184 m from the hub. Between the same main-road stations the three paths are 428.42, 63.70 and 531.97 m long, respectively. Independent east–west traffic follows an unbroken 832.99 m circuit.

The curb, splitter, flower beds, chevrons, advance maps, driveways, windmill and moving sails are rendered in 3D. Repeated parts share geometry or material batches. The island contact calculation uses the nearest point of the oriented vehicle footprint to a disc. Splitters share two convex boundaries with the visual model. Outer road bounds sample the corners and side midpoints. Contact remains a simplified stop response. Fences, vegetation and decorative street furniture are scenery.

## Priority and recording

Priority follows [French road code R415-10](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006842250/2026-07-02). An arriving car considers circulating traffic and left approaches that are likely to enter before it can stop. It estimates arrival time at the shared arc and accounts for its own delay. It may stop in anticipation. Cars on common sections follow by lane distance. The default 4.7 s gap is an engineering choice, adjustable from 3.3 to 6.6 s. [FHWA field observations](https://highways.fhwa.dot.gov/sites/fhwa.dot.gov/files/2022-06/fhwasa15070_0.pdf#page=18) illustrate the spread of measured headways at US sites. They do not calibrate this junction to a French population.

Both the route pilot and other traffic indicate around the junction. Q, E and B let the driver toggle left, right and hazards in manual or shadow driving. The flash period is 43 simulation ticks. The [paired browser check](../evidence/yield.json) compares lights on and off at identical state and viewpoint. It counted 21 brightened pixels on each commanded side and 42 for hazards. This tests the rear view at one time of day.

The recorder preserves the original loop station s. A branch can leave s unchanged for a long time. Use meters for distance traveled and x, z, h for physical pose. On the east and west routes spur contains the arm, signed distance t along the tour from the initial tangent and lateral offset d. A continuous cross-traffic car carries orbit. The CSV adds odometer, branch progress, indicator and the actor receiving priority. The yield event requires an actual braking request and a priority target. A projected conflict assumes constant heading and speed. It can disappear as the other car turns.

## Results

| Measurement | Observed |
| --- | --- |
| [27 scripted approaches](../evidence/circle-flow.json) across three exits and nine parameter sets | 12.141 km over 2,207.62 simulated seconds, all completed |
| Crossing the internal entry threshold | 658 entries, 382 cross-traffic passes at the tangent |
| Stationary footprint to outer edge of yield marking | Minimum 0.383 m over 71,798 qualifying actor-ticks |
| Gap test | 10 runs had an eligible already committed vehicle at admission. Shortest estimated gap 4.578 s, smallest margin 1.278 s above the corresponding requested value |
| [Wider traffic regression](../evidence/traffic-circle.json) at 13 starts plus two crowded settings | 13.725 km in 15 × 90 s, 632 side-road passes, zero detected red entries, overlaps, emergency clamps or contacts |
| [Mill Road endurance](../evidence/endurance-zone12.json) | 115.013 s, 59.83 displayed frames/s, 0.99989× simulation rate, 6,906 of 6,906 expected images, 11 parts totaling 675,208,334 bytes |
| Frame pacing | p95 27.3 ms, p99 32.8 ms, maximum 175.9 ms, 3 intervals above 50 ms |
| Capture memory | 215 MiB peak sampled main JS heap, peak encoder queue 33.75 MiB. GPU, worker and total browser memory excluded |
| Reopening from storage | 1.835 s to index 2,301 states, 70 seeks at median 9.2 ms and p95 16.5 ms. 24 s of replay crossed three parts with 479 successive state changes |
| [Short sample](../evidence/yield.csv) | 49.32 m, 912 images and 303 state comparisons in permuted seek order. The car gave way to 19, with 119 states below 0.35 m/s while yielding. No reported contact |

The roundabout check looks for nearby overlaps every tick and tests local traffic against road boundaries every seventh tick. It found no reported contact, overlap, sampled boundary failure, or stop beyond 7.21 m/s² for other vehicles. The gap screen uses a 0.12 s tolerance and a constant-speed estimate with a 2 m/s floor. Each held observation is a time sample, so a long stop contributes many observations. These results cover a small deterministic selection.

The endurance run used hardware-accelerated Chrome on an RTX 4060, Balanced at 1280 × 720, a warmed renderer, the built-in route pilot and six 960 × 512 optical cameras at 10 Hz with automatic exposure. Native REFe inference is excluded. The [movie timeline](../evidence/circle-timeline.json) specifies staged shots with two ticks per encoded frame. The [six-camera film](../evidence/TaniWorld-yield.mp4) uses the stored JPEGs at 10 Hz. The separate endurance test measures wall time.

## Limits

Navigation follows three planned tours. Manual driving can choose a different exit, but arbitrary turns can produce discontinuities in the main-road station and offset or confuse the next instruction. Branch recognition uses heading and nearby path distance. It cannot infer every intended destination. Houses repeat, some distant plants use intersecting planes and the lighting has no full global illumination solution. The camera and behavior models lack independent real-world validation.

For reproduction, see the commands in [README](../README.md). The automated suite passed 41 tests at this checkpoint.

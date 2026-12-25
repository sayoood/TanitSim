# Road markings, East Works and five driving challenges

TaniWorld 0.87.1 • [Open the film and comparison viewer](road-review-87.html) • [Inspect the measured results](../evidence/summary87.json)

## Try a drive

Reload the simulator after saving any recording. Use the location menu at the top centre and choose East Works or one of the five new locations at the bottom. Select **Route pilot** to reproduce the simulator driver's response. **Traffic & pedestrians** now includes **Roadworks crew** and **Mill Narrows priority**. Apply & restart resets the drive. The new locations reuse the existing road network. They are selectable test starts, separate from Navigator destinations.

| Location | Behaviour seen with the Q4 | Film | Full replay |
|---|---|---|---|
| East Works | Three workers walk, pause to inspect and turn behind the taper and the barriers. | [Watch](../evidence/TaniWorld-road87-works.mp4) | [21 s ZIP](../evidence/road87-replay-works.zip) |
| Mill Narrows | Arrival order gives the approaching car the gap. The Q4 waits 8.90 s. | [Watch](../evidence/TaniWorld-road87-passage.mp4) | [28 s ZIP](../evidence/road87-replay-passage.zip) |
| Mill Narrows | Choose Ego first. The oncoming car stops for 7.25 s. | [Watch](../evidence/TaniWorld-road87-yield.mp4) | [22 s ZIP](../evidence/road87-replay-yield.zip) |
| School Crossing | A ball bounces into the road. A child follows, stops and returns. The Q4 waits for green. | [Watch](../evidence/TaniWorld-road87-play.mp4) | [28 s ZIP](../evidence/road87-replay-play.zip) |
| Civic March | Twelve marchers with four placards cross in staggered rows. The Q4 clears the junction after the signal permits. | [Watch](../evidence/TaniWorld-road87-march.mp4) | [32 s ZIP](../evidence/road87-replay-march.zip) |
| Loose Load | A roll slips off the truck roof, falls and rolls toward the shoulder. | [Watch](../evidence/TaniWorld-road87-load.mp4) | [10 s ZIP](../evidence/road87-replay-load.zip) |
| Viaduct Drop | A wheel rolls off a bridge rail, bounces and clears the Q4's path. | [Watch](../evidence/TaniWorld-road87-bridge.mp4) | [10 s ZIP](../evidence/road87-replay-bridge.zip) |

The driver in these runs is the built-in Route pilot. It uses simulation state to judge right of way and respond to hazards. The phase and object arrays stay out of the learned driver's observation. The scenarios isolate the encounter by clearing nearby procedural traffic at spawn. The new participants follow authored rules. Mill Narrows uses arrival estimates, an approach commitment, a timeout for an unused priority and a separation check. Ego first also starts the opposing vehicle 20 m farther away. The runs are two different initial conditions. Release means the scripted conflict has cleared. A red light can still require waiting.

## Later arrivals at Mill Narrows

[Watch the fixed camera](../evidence/TaniWorld-road87-later.mp4) • [Read the passage log](../evidence/road87-later.json)

The first 155-second test exposed seven background vehicles following the original lane centres through the barriers after the initial encounter. Build 0.87.1 extends the same taper to later arrivals. Only the lead vehicle from each direction may request the passage. Occupancy takes priority over predicted arrival times. When the lead driver leaves, the next driver may enter. This rule controls simulated traffic and the Route pilot. It does not take control of a manual or REFe driver.

An automated 230-second run samples the full 52 m approach and exit envelope at 60 Hz. Twelve vehicles including the Q4 crossed one at a time. No vehicle touched a barrier in the measured throat. A separate six-car queue test checks simultaneous arrivals in both directions. The original seven recordings were made with 0.87.0. Their comparison against 0.87.1 checks that the first encounter still follows the saved motion.

## Road review

- The main loop now paints lane divisions in road coordinates. The shader measures lateral distance to the road edge and integrates the dash pattern over the pixel footprint. This follows a narrowing road without the old overlapping two-metre boxes. It leaves space around all three junctions, removes the divider at the roadworks merge and interrupts the centre line at the single-file section.
- The crossing bars run parallel to the travel direction of each road they interrupt. The longitudinal stripes and parking dividers stop outside the crossing. The bars are 0.50 m wide with 0.51 m gaps. Main-road bars are 2.86 m long and transverse ones are 2.52 m long. The French reference is [Cerema, IISR part 7, article 118](https://equipementsdelaroute.cerema.fr/IMG/pdf/IISR_7ePARTIE_vc20121231_cle5bbcd9.pdf#page=38).
- On Palm Promenade, markings follow the median offset and curb through the widening. The receiving arrows already point along the outbound lanes. Orchard Circle uses its own curved paint and yield bars. The review sampled approaches and inspected layout code. It does not certify every sign or jurisdictional requirement.
- The cone profile has a hollow top, two distinct bands and a bevelled rubber base. Nominal height and footprint follow the [Aximum K5a reference](https://www.aximum.com/sites/default/files/pdf-documentation/CONE-K5A-PREMIUM.pdf#page=2). Reflectance is an approximation. The new barrier row separates excavators and people from traffic. The surveyors' poles stay rigid while walking. Inspection poses deform the existing scanned meshes.
- The verge now clears driveway aprons. The lower terrain underlay, filtered noise and reduced grass clumps reduce competing surfaces. Moving the near plane from 5 to 23 cm in front and drone previews improves depth precision. The cabin, sensor cameras and depth labels keep their previous near plane.

## Roadside stability

Each camera moved forward in 4 mm increments for 15 frames with time and wind frozen. Each row has 172,312 comparisons across projected near-ground sample points. A jump means an absolute luminance change greater than 18 on an 8-bit scale. These are sample counts, not counts of distinct visible flashes. Vegetation above the reference plane can contribute motion parallax. See [baseline](../evidence/road87-baseline.json) and [installed design](../evidence/road87-stability.json).

| Region | Before | Retained | Rejected coverage experiment |
|---|---:|---:|---:|
| Near the village wall | 483 | 208 | 129 |
| Grass | 504 | 185 | 495 |
| Merge edge | 205 | 0 | 0 |
| Open countryside | 186 | 184 | 1,057 |
| Driveway | 0 | 0 | 0 |

The combined count fell from 1,378 to 577, a 58.1% reduction. The [coverage experiment](../evidence/road87-trial.json) smoothed one wall patch but worsened distant grass, so it was removed. The driveway test did not reproduce the original flicker. The rural result and moving foliage still require further work.


## Verification and limits

The installed regression suite passed 351 tests. A browser survey produced 54 views from 18 main-loop poses. The location menu, crew and priority selectors, and ZIP import were exercised on the installed build. [Browser checks](../evidence/road87-menu.json) include Palm Promenade and Orchard Circle. A second seed, 83, ran for 45 seconds in each of the six locations without a logged ego impact or emergency clamp.

The seven archived sessions contain 151 simulated seconds, 3,020 state rows and 755 sets of forward JPEG, depth and instance maps. A separate replay pass generated 1,510 label rows. Object IDs survive replay. The review requires each target, including the ball, wheel and all twelve marchers, to occupy pixels in at least one saved camera frame. These 640 × 360, 5 Hz captures keep the evidence portable. They do not measure sensor throughput. The films sample the renderer every four physics ticks at 1280 × 720, with a different viewing angle from the recorded sensor. They contain selected intervals of those drives.

The 60 Hz simulation uses gravity, a restitution coefficient and drag for the falling and rolling objects. Contact uses horizontal oriented boxes and vertical overlap with ego height. A footprint check can stop a vehicle when it touches a cone. The simulator does not model cone crushing, debris fragmentation or a general rigid-body contact solver. The child uses a scaled walking rig with a backpack. Placard grips, hand poses and the workers' gait are approximations. The march and play scenarios have scripted objectives. These tests establish repeatable simulator behaviour for the specified drives. They do not demonstrate learned-driver competence or sensor fidelity for real-world deployment.

### Reproduce locally

- Run `node tools/passage87.mjs` for the extended traffic check. The fixed camera film covers seconds 99 through 127.
- Run `node tools/review87.mjs` to verify the stored clips, replay ZIPs, scenario transitions, driver motion and visible labels. This reads the clips with ffprobe and re-integrates the physics with the archived configurations.
- Run `node tools/records87.mjs --disk` for fresh labelled ZIPs and `node tools/road87.mjs --disk` for the films. These overwrite the matching local evidence files. Both use Chrome. The films also require FFmpeg. Use a separate working copy when comparing revisions.
- Run `node tools/verge87.mjs --disk` for the camera stability probe. The optional previous-build run requires a saved 0.86.1 source tree under `published/src`. The two builds must use the same assets and camera settings.

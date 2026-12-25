# 84 · Finishing the turn and measuring spray in four cameras

[Watch the Q4 recover and complete the turn](../evidence/TaniWorld-turn84.mp4) · [Compare wheel spray](../evidence/TaniWorld-spray84.mp4) · [Watch assisted REFe](../evidence/TaniWorld-drive84.mp4) · [Review measurements](../evidence/summary84.json)

## Central Boulevard

Save any recording before reloading [TaniWorld](http://127.0.0.1:4173/). Press **K** for keyboard control. If the car is stationary on the crossing with no contact warning, check for pedestrians and traffic. Use **↑** or **W** to move before steering right. If the brake and accelerator are pressed together the brake wins. The new status line explains this and shows when the front wheels are turning at rest.

A tight approach can still put a tyre against the curb. Release the accelerator and steering keys. Brake to rest with **↓** or **S**. Tap **X** and check for **R**. Follow the steering prompt. If it says **Hold Z**, do so at rest until the reverse prompt appears, then release Z. If it calls for a direction, hold that direction as instructed. Check behind and use **↑** or **W** briefly to back up. Brake to rest and tap **X** to return to Drive. Allow more clearance on the second approach. The driver applies the pedals and checks for traffic. The steering guide evaluates static curb clearance.

The screenshot showed 0 km/h and Drive at 02:19. It did not include a key history. The [first reconstruction](iteration-72.md) identified an oversized collision envelope at curb height. The [next test](iteration-83.md) identified a steering hold that expired on a short forward roll. This release adds prompts in the driver's active key set and tests the entire turn after an actual contact.

The [installed Chrome trial](../evidence/turn84-installed.json) used arrow keys, X and Z in normal traffic. There was no reset or repositioning. The Q4 rolled forward 14.17 cm after the front right tyre touched the curb. The driver stopped, selected reverse and aligned the wheels without moving the car. It backed up 2.118 m in the first second of reverse throttle. After selecting Drive it travelled another **37.464 m**, turned onto the side street and stopped facing 90.24°. Peak speed was 34.73 km/h. The one initial contact remained the only contact. No emergency traffic clamp occurred. The film shows the final 11.17 simulated seconds at half speed with the corresponding controls.

All 527 motion samples in [three other installed trials](../evidence/arrows84.json) matched the previous release. From rest, simultaneous ↑ and ↓ held the Q4 still. Releasing ↓ while keeping ↑ pressed moved it 13.90 cm in 0.25 s. The local and installed suites each passed 324 of 324 checks. The findings cover these approaches and input sequences. There is no guarantee of reverse clearance in surrounding traffic.

## Tyre spray in rain and snow

Select **Weather → Rain and snow → Surface detail**, then **Tyre spray → On** or **Off** before a drive. The option survives weather presets and is stored with each recording. Legacy recordings with no spray option retain their old rendering. Use Off for the previous visual baseline.

The [FZD road spray protocol](https://www.fzd-datasets.de/spray) studies passing and following vehicles at multiple water levels using radar and lidar. Experiments on [heavy vehicle spray](https://www.sciencedirect.com/science/article/pii/S0167610521002130) describe how smaller droplets follow the surrounding airflow more readily. These observations informed the separation into mist and larger ballistic groups. The supplied winter driving reference informed the low trail behind the rear wheels. Neither source establishes optical density for this Q4. The coefficients are visual estimates. The simulator still needs measured wet-road RGB at comparable speeds and water depths.

* The [wheel sampler](../src/spray-path.js) reconstructs release positions at 30 Hz from a 10 Hz history of up to 18 nearby vehicles including the ego. It uses each fitted traffic mesh's axle offsets and the Q4's existing ±0.81 m tread bands, 27.5 mm outboard of the rear hub centres. It excludes elevated traffic, reverse travel, motion below 2.4 m/s, discontinuities and retired owners. Only the rear pair emits.
* The [renderer](../src/spray.js) submits two instanced sets of closed 3D meshes. Mist opacity depends on the ray through an ellipsoid, evolving 3D noise, speed, wetness and age. Droplet groups use gravity and linear drag. With time constant τ the initial velocity contributes displacement v₀τ(1−exp(−t/τ)). Gravity adds −gτ[t−τ(1−exp(−t/τ))] vertically. Mist expires after 1.3 s. Individual drops are represented in groups. Lighting, aerodynamic flow and snow entrainment remain approximations.
* All cameras share birth positions and deterministic seeds. Transparent spray tests against solid depth and never writes it. Depth and instance labels describe opaque surfaces behind the spray. There is no per-pixel spray attenuation label yet.
* The [recorder](../src/imprints.js) starts each split clip with enough history for a standalone seek. Switching between rain-only and snow resets the wheel history. [Tests](../tests/spray84.test.mjs) compare reverse-order seeks against the original wheel emissions and reject inconsistent options. The actual four-part assisted recording yielded spray packets at 600 of 601 states in reverse seek order. The initial stationary frame has no history.

## Paired camera review

The [capture tool](../tools/spray84.mjs) reran the [earlier controls](../evidence/stone82-rainc-review.json) at 60 Hz. At each of 301 poses it alternated which variant rendered first. Four calibrated 960 × 512 views used batch readback. The first visual trial produced conspicuous white plumes at town speeds. The final pass lowers the density and moves the expansion closer to the pavement.

| Trial | Matched poses | Depth and ID pairs checked | Different JPEGs in front, left, right, rear |
|---|---:|---:|---|
| [Rain](../evidence/spray84-rain.json) | 301 | 104 / 104 equal | 300, 56, 0, 300 |
| [Snow](../evidence/spray84-snow.json) | 9 | 36 / 36 equal | 8, 0, 0, 8 |
| [Installed rain](../evidence/spray84-installed.json) | 9 | 36 / 36 equal | 8, 0, 0, 8 |

The long rain pass on the RTX 4060 measured median / p95 scene update and four-camera JPEG capture of **31.9 / 36.0 ms** with spray off and **32.0 / 36.3 ms** with it on. This single paired sweep excludes model inference, map export, display and evidence I/O. It cannot resolve a reliable cost as small as the median difference.

Across the short installed run and the long development run, **71 of 72** overlapping JPEGs were byte-identical. At 15.0 s the rear image with spray enabled differed inside a 16 × 16 block near a tree, at most two channel levels. The cause remains unresolved. [Re-running just that difference](../evidence/recheck84.json) preserved candidate 9. Endpoint changes were 0.13 mm in FP32 and 0.42 mm in TensorRT. The camera check in the separate assisted run also observed changes on its first two comparisons before stabilizing.

## Separating visual sensitivity from reduced precision

The [offline comparison](../tools/infer84.py) used [26 matched sets](../evidence/spray84-rain.zip) including the initial control and every 1.2 s from 0.6 s. It checked the camera settings against the archived calibration and C1's baked geometry. The pose, speed, navigation, tyre angle and camera calibration were held fixed. These samples are correlated and have no independent ground truth for which candidate should win.

| Change at fixed pose | Winning candidate changed | Largest shift in the four-second endpoint |
|---|---:|---:|
| Spray off to on, native FP32 | 9 / 26 | 5.675 m |
| Spray off to on, mixed TensorRT | 10 / 26 | 5.666 m |
| FP32 to mixed TensorRT, spray off | 1 / 26 | 1.107 m |
| FP32 to mixed TensorRT, spray on | 0 / 26 | 0.017 m |

None of the 52 native output tensor pairs matched TensorRT byte for byte. The changed selection without spray was at 11.4 s. The [full outputs and controls](../evidence/infer84.json) remain available. Native FP32 remains the reference. The mixed engine is an opt-in speed tradeoff.

The [camera isolation test](../tools/isolate84.py) evaluated 48 combinations at ten poses where native candidate selection or pedal direction changed. It spliced whole camera inputs offline and verified both endpoint tensor hashes against the original evaluation. The front image alone reproduced all nine changes in native candidate selection. At 5.4 s a side or rear change alone could also change the winner. At 24.6 s the same candidate changed from a very small brake command to a very small throttle command.

At 15.0 s the original winner led by just 0.000185 in score. The [individual camera results](../evidence/isolate84.json) show the sensitivity of the selection.

| Views receiving the new image | Winner | Forward endpoint | Left endpoint |
|---|---:|---:|---:|
| None | 54 | 29.994 m | −1.600 m |
| Rear only | 54 | 29.996 m | −1.600 m |
| Front only | 9 | 24.318 m | −1.527 m |
| Front and rear | 9 | 24.320 m | −1.528 m |

This is a change in predicted distance under different visual conditions. It does not measure a collision, an executed displacement or accuracy loss. The camera comparison uses the whole encoded view, so it cannot localize causality to a particular pixel or object.

## Driving and release checks

A separate [synchronized drive](../evidence/stone84-rain-review.json) used mixed TensorRT with the existing camera-based shoulder steering aid. At 30 simulated seconds the car had covered 187.87 m without contacts or emergency traffic clamps. Minimum measured side margin was 40.3 cm. The [independent edge check](../evidence/stone84-rain-edge80.json) repeated 301 of 301 estimates, with 3.06 cm p95 absolute offset error against simulated geometry. The aid changed steering 247 times. It retained every winning candidate. Navigation stayed straight throughout and the trial stopped at its test horizon before route completion.

| Criterion | Measured result | Assessment |
|---|---|---|
| Q4 can leave the corner after a glancing hit | 37.46 m after shifting back to Drive | Passed for this turn |
| Solid depth and ID integrity | 176 of 176 sampled camera pairs | Passed for these samples |
| Identical RGB on repeat | 71 of 72 JPEGs | Open |
| Unassisted REFe driving | 247 steering adjustments | Unproven |
| Inference below 100 ms | 0 of 301, median 170.12 ms and p95 175.38 ms | Missed |
| Native numerical parity | 0 of 52 identical outputs | Missed |
| Photorealism against measured spray | No matched physical camera trial | Unverified |

Median / p95 bridge requests took 179.8 / 185.5 ms. The synchronized run used 71.18 wall seconds for 30 simulation seconds. The film plays at simulation speed. There were four local HTTP timeout messages during the test. The complete [trace](../evidence/stone84-rain-trace.jsonl), 1,204 camera images, 301 responses and 601 replay states passed verification. Open all four clips together in Replay to inspect the drive. [Part 1](../evidence/stone84-rain-1.zip) · [Part 2](../evidence/stone84-rain-2.zip) · [Part 3](../evidence/stone84-rain-3.zip) · [Part 4](../evidence/stone84-rain-4.zip)

Run `node tools/review84.mjs` to verify the installed evidence. The [checker](../tools/review84.mjs) validates the video hashes, key traces, maps, sampled images, comparison inputs, engine identity, archive hashes, reversed replay and steering intervention count. The local browser and model tests used the PC's RTX 4060. The DGX Spark constitution check found another project's extraction job active under shared access at 96% GPU use. This iteration made a bounded read-only status check and created, modified and deleted no remote jobs or files. The [drive report](../evidence/stone84-rain-review.json) contains the engine, checkpoint and trace hashes. No model weights or engine files were deployed.

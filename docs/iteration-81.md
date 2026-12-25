# 81 · Wet asphalt, packed snow and steering on Stone Lane

[Compare snow surfaces](../evidence/TaniWorld-snow81.mp4) · [Compare wet asphalt](../evidence/TaniWorld-rain81.mp4) · [Watch assisted REFe in rain and snow](../evidence/TaniWorld-drives81.mp4) · [Check the steering change](../evidence/TaniWorld-midpoint81.mp4) · [Inspect measurements](../evidence/summary81.json)

## Driving

Save an active recording, then reload [TaniWorld](http://127.0.0.1:4173/). Select **Weather and time → Rain and snow → Surface detail** or **Original** before starting a trip or recording. Choose Rain or Snow. The effect is easiest to see on unmarked Stone Lane in Front view. The preset keeps your surface choice. On earlier recordings without this option the renderer uses the original appearance.

For the Central Boulevard stop on the crossing at 02:19 see [keyboard recovery](iteration-79.md). A genuine curb contact can require a short reverse maneuver. Release throttle and steering, tap X at rest and check for R. If prompted to hold Z, wait for the back-up prompt. Check the road behind and use W briefly. S brakes and X at rest returns to Drive. The optional alignment assistance only steers.

## Scene design

The user's winter road and city tram photographs show granular slush, repeated wheel paths and snow heaped on the verge. The [ETH Zurich ACDC collection](https://acdc.vision.ee.ethz.ch/overview) pairs adverse-weather driving imagery with corresponding clear views. This study uses that comparison principle. Two renders share the exact same simulated pose and surrounding traffic. No ACDC images were imported or used for training.

The [road shader](../src/road-weather.js) separates wet aggregate from standing water, following the distinction in [Sébastien Lagarde's wet surface article](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/). The existing Poly Haven asphalt maps, repairs and troughs modulate water coverage. A shallow-angle Fresnel term, three reflection samples and local roughness reduce the uniform mirror appearance. The water distribution is a shading approximation. It does not solve surface flow or aquaplaning.

The older narrow-road tracks used a 3.70 m pitch. Stone Lane traffic travels about 1.52 m from the road centre. The revised narrow segment uses 3.04 m pitch with an 18 m transition, 1.586 m between tracks and a varying offset. A six-second rolling history of actual wheel impressions overlays the older packed channels. These persistent paths are a visual prior, independent of the current driver. A test of driving on untouched snow would require removing them.

The [snowbanks](../src/snowbank.js) use indexed meshes in 96 m sections with eight vertices per cross section per side. They rise with snow cover and taper to below ground at driveway openings. They contribute to depth. The material and these banks do not add a collision barrier or change tyre mechanics. The [precipitation shader](../src/precipitation.js) moves up to 9,200 instanced particles relative to the camera with wind, speed and simulation time. It excludes precipitation streaks from solid depth labels. It does not reproduce physical light scattering, individual windshield droplet optics or volumetric spray.

## Material source

Built-in ImageGen produced the [granular snow material](../public/granular-snow.png). It is synthetic, despite the photographic language in the prompt. The browser converts it to a single-channel texture for the snow surface and the 3D banks. No SAM 3D mesh, photographic reconstruction or training data from the reference video is claimed for this change.

Exact generation prompt

> Square seamless repeating PBR material scan of a 2.4 metre by 2.4 metre patch of granular wet old road snow and slush in the French Alps, camera perfectly vertical looking straight down, ortho flat field albedo. Authentic natural texture. About 70 percent light grey compacted granular crust, 24 percent darker grey translucent wet clustered ice and melt grooves, scattered sparse tiny near-black grit from road salt and mineral aggregate, occasional little chunks of churned snow 3 to 8 cm. Heterogeneous fine detail in random small clusters throughout from edge to edge, weak lengthwise streaks oriented vertically. Diffuse neutral overcast daylight, even exposure all over and no directional shadow, very sharp photogrammetry quality. All four edges tile. A single uniform scale, seamless texture filling entire frame. Exclude tire tread prints, tire track lines, footprints, big rocks, paint, borders, horizons, sky, vehicles, objects, text, watermarks and graphics.

## Three completed drives and one interruption

[Inspect front camera samples with projected road edges](../evidence/TaniWorld-stone81.html) · [Rain log](../evidence/stone81-rainretry-review.json) · [First snow log](../evidence/stone81-snow-review.json) · [Revised snow log](../evidence/stone81-snowmid-review.json)

All completed trials used a fresh Chrome session, an RTX 4060, the same mixed FP16 and FP32 C1 engine, four calibrated cameras, the Q4, Navigator 5 → 6, unmarked road, seed 42, feedback control and a 30 s limit. Each recorded 1,204 images, 601 saved states and 301 decisions. Each recording reopened in Replay. The route continued beyond the test horizon. The only navigation command in these completed clips was straight.

The [experimental bridge](../tools/candidates77.py) preserves the winning trajectory and brake requests and uses the [longer acceleration preview](../tools/horizon77.py). It bounds steering with a camera-derived estimate of either the right road edge or the two wheel tracks. The estimate uses CAM_F0 without map geometry or actor labels. These are assisted tests. They do not establish that the standard REFe controller could drive this segment on its own. The user-facing driving modes and engine outputs are unchanged.

| Trial | Travel | Tightest body clearance | Steering changes | Inference p50 / p95 | Request p50 / p95 | Simulation speed |
|---|---:|---:|---:|---:|---:|---:|
| Rain, shoulder, retry | 180.24 m | 40.3 cm | 243 | 172.4 / 177.5 ms | 182.4 / 188.7 ms | 0.429× |
| Snow, earlier offset | 184.60 m | 7.0 cm | 227 | 170.0 / 174.7 ms | 180.0 / 186.6 ms | 0.404× |
| Snow, centred | 180.83 m | 24.9 cm | 249 | 169.5 / 175.6 ms | 179.9 / 186.3 ms | 0.407× |

Minimum clearance covers the full vehicle at 60 Hz. All three completed runs passed the 100 m short test with no ego contact, traffic clamp, lane breach or route departure. Zero of 903 completed-run requests were under 100 ms. Request time excludes camera acquisition. Inference alone exceeds the budget. The browser comparison below is separate. Neither an exact FP32 comparison nor a task-level equivalence test was performed here. The TensorRT engine remains mixed precision. No Spark workload was changed.

After the first snow drive the [offline inspection](../tools/edge-check80.py) found a signed median error of −26.1 cm in the inferred shoulder. The [earlier detector](../tools/ruts80.py) assumed a shoulder 1.50 m from the midpoint but the [steering controller](../tools/edge80.py) subtracted 1.68 m. The resulting 18 cm left offset matters when the packed channels follow the vehicle tracks more closely. In the new **tracks3** experiment both use 1.68 m. This cancels the assumed distance in the steering target while retaining the plausibility check on the estimate. The two snow drives had identical first observations and outputs. The revised estimate's signed median error was −8.1 cm and its 95th percentile absolute error fell from 31.8 to 13.9 cm. The shoulder distance remains an assumption. The rain estimate's 95th percentile absolute error was 3.0 cm.

The first rain attempt lost its local connection at tick 1452. The [interrupted log](../evidence/stone81-rain-trace.jsonl) ends at 24.1 s with 242 responses and no finalized ZIP. The retry started from zero using **--reuse**, which uses HTTP/1.1 on the serial loopback experiment. It retained the one-second idle socket timeout. All 301 inference requests used one connection. Idle connections timed out outside this stream. No missed decision was replayed or synthesized. The cause of the timeout and its recurrence rate remain unknown. The first request had identical images and outputs. At 0.1 s the fourth JPEG and network outputs differed despite identical ego inputs. This remains a cross-session reproducibility issue. The earlier [study 80](iteration-80.md) rain result was 85.83 m. The new distance alone cannot establish the cause of the improvement.

## Matched renders

The [capture tool](../tools/weather81.mjs) reconstructs the [dry reference trip](../evidence/stone80-edge-review.json) by integrating recorded controls. It asserts the tick, travel and speed at every decision. The films use exactly the same poses, traffic, calibration and simulated times on each side. Each weather condition has 301 front camera pairs. Of these positions 35 also have all three other cameras. In each weather condition 406 of 406 image pairs differed. All 24 dry pairs matched byte for byte. This controls for appearance changes and does not rate visual fidelity.

One early timing pass reused the rolling canvas during the second snow render. The [published measurements](../evidence/weather81-match.json) invalidate the same wheel history on each side, alternate order and include the view update and JPEG path. These wall-clock camera times came from Chrome on the RTX 4060 after warm-up, without inference. Small differences from one run are not evidence of a repeatable speedup.

| Condition | Original four-camera p50 / p95 | Revised four-camera p50 / p95 | Original front p50 / p95 | Revised front p50 / p95 |
|---|---:|---:|---:|---:|
| Rain | 31.6 / 38.3 ms | 30.9 / 34.2 ms | 10.4 / 12.0 ms | 10.2 / 11.6 ms |
| Snow | 39.6 / 48.2 ms | 39.8 / 47.6 ms | 22.7 / 30.5 ms | 22.6 / 30.5 ms |

The depth test decodes the production 16-bit PNGs at 6.4 and 12.6 s. After a warm-up render, repeated captures of each setting were identical. Dry and wet geometry matched between settings. In snow, 17,922 and 23,366 pixels moved nearer, including 17,160 and 22,625 by more than 5 cm. No pixels moved farther. The first cold dry capture had 132 depth values different from its repeat, concentrated around distant vehicles. That cold-start discrepancy remains separate from the matched results.

## Verification and review

[Watch three keyboard tests](../evidence/TaniWorld-crossing81.mp4) · [Inspect the arrow inputs](../evidence/arrows81.json) · [View the original position](../evidence/arrows81-8340.jpg) · [See the back-up prompt](../evidence/arrows81-8512.jpg) · [Inspect installed camera checks](../evidence/weather81-installed.json)

The original keystroke log was unavailable. The screenshot reconstruction on the running 4173 server used a separate Chrome profile and fixed simulation ticks at the same stop time, 02:19. The regular turn moved 33.08 m in the next four seconds with no contact. This full-throttle stress test exceeded the simulated limit. Each tighter turn touched the curb once and reversed 2.118 m in one second of throttle. In the rear tyre case, Z aligned the wheels at rest before reversing. All 527 state samples matched the recorded WASD reference with the arrow inputs. The film reproduces the 428 samples at or after 02:19, at 30 frames per second. The labels show keys held through each update. The X taps are instantaneous gear changes. The [installation check](../tools/installed81.mjs) compares the filmed positions, headings, wheel angle, speed, controls and gear against the first arrow run and verifies the video hash.

The [independent control reconstruction](../tools/review77.mjs) and [archive review](../tools/review81.mjs) check every completed drive against its model outputs, images, controls and integrated positions. Offline reading of the recorded JPEGs reproduced all 903 online road estimates. The [viewer](../evidence/TaniWorld-stone81.html) includes a sample every half second plus diagnostic frames. Its edge overlays are for review only. The original eight-drive viewer and this three-drive viewer both passed local playback, overlay, worst-error and 375 px layout checks.

| Criterion | Evidence | Review |
|---|---|---|
| Keyboard and recovery | 3 of 3 reconstructed cases | Pass for these inputs |
| Weather integration | 144 of 144 sampled JPEGs matched between staging and installation, including both settings | Pass for this sample |
| Geometry labels | 2 warm snow views changed only toward the camera, 4 dry or rain views unchanged | Cold start remains open |
| Simulation and camera regressions | 315 of 315 Node tests and 6 of 6 Python tests on both copies | Pass |
| Assisted unmarked driving | 3 of 3 completed trials, 1 additional interrupted attempt | Limited to this segment and seed |
| Real-time inference | 0 of 903 under 100 ms | Miss |
| Real camera equivalence | No physical rig comparison | Unverified |

Priorities for the next review are isolating the first-frame depth difference and cross-session JPEG variation, testing fresh snow without a persistent wheel-path cue, additional traffic seeds, and reducing inference time with fixed inputs and FP32 comparisons. Clearance and segmentation need separate testing around junctions, mixed precipitation and ploughed entrances. Visible repetition in the village, lack of dynamic tyre spray and the absence of real capture calibration prevent a photorealism claim.

## Reproduction

The archived summary can be checked without the model. From the project directory run `node tools/review81.mjs rainretry snow snowmid --check`. The [weather comparison](../tools/weather81.mjs) expects the archived study 80 dry drive. The [installed keyboard test](../tools/arrows81.mjs) and [drone capture](../tools/crossing81.mjs) use a running 0.81 server. They require Chrome and Playwright Core. Work in a separate copy when regenerating derived files.

```powershell
node --import ./tools/test-imports.mjs --test tests/*.test.mjs
& "$HOME/venvs/tanitad/Scripts/python.exe" -B tools/test_edge80.py
node tools/weather81.mjs --disk --pass=local --quick
node tools/arrows81.mjs
node tools/crossing81.mjs
node tools/film-crossing81.mjs
node tools/installed81.mjs
node tools/index80.mjs --weather81
node tools/view80.mjs --weather81
```

With a prepared local C1 TensorRT engine and free loopback port 8787, these commands use new recording names. Each completes before starting the next.

```powershell
$env:TANI_PYTHON = "$HOME/venvs/tanitad/Scripts/python.exe"
node tools/run77.mjs --disk --name=local81-snow --experiment=tracks2 --weather=snow
node tools/run77.mjs --disk --name=local81-centred --experiment=tracks3 --weather=snow
node tools/run77.mjs --disk --name=local81-rain --experiment=edge --weather=rain --reuse
$runs = 'local81-snow','local81-centred','local81-rain'
node tools/review77.mjs @runs
node tools/truth80.mjs @runs
& "$HOME/venvs/tanitad/Scripts/python.exe" -B tools/edge-check80.py @runs
```

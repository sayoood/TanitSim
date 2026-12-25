# TaniWorld 0.86 · The crossing at night

[Watch both lamp settings at the same time](../evidence/TaniWorld-rear86.mp4) · [Inspect the measurements](../evidence/summary86.json) · [Watch the Q4 recover from the curb](../evidence/TaniWorld-retry85.mp4)

## When the Q4 stops in a turn

Save any recording before reloading [TaniWorld](http://127.0.0.1:4173/). Press **K** to select the keyboard in Manual. If you have stopped in Drive and the way is clear, release **↓**, **S** and **Space** and press **↑** or **W**. Right and left steer the wheels even when the car has no forward motion.

If the HUD names a curb, release the accelerator, brake to rest, tap **X** and check for **R** on the speed display. If prompted, hold **Z** with the steering and accelerator released until the prompt changes. Some positions need a specific steering key instead. Check behind you. Use **↑** or **W** briefly to back up, then brake to a stop and tap **X** to return to Drive. The guidance checks the curb geometry. You must still account for pedestrians and other traffic.

The original screen showed 0.05 km and 2 minutes 19 seconds with no visible impact message. Those observations cannot identify the exact cause. In [the installed browser test](../evidence/arrows86.json) the Q4 stopped at 53.33 m facing 54.2° into the turn. At the same elapsed time it [left the crossing](../evidence/arrows86-8580.jpg) and travelled 33.08 m in four seconds without contact. Two deliberately tighter approaches each brought a right tyre against the curb and then reversed 2.12 m each with no second contact. The steering guide and second attempt fix are described in [0.85.1](iteration-85-1.md). This release keeps their dynamics and checks the keyboard paths again.

## Camera response

In Weather, **Rear lamps** selects **Light guides** or **Original**. The first is the new default for separated materials, light dust and road spray. The original scan has its own lamps. Choose the setting before recording or starting a trip. A recording carries one choice through all parts and frames. Previously recorded clips without the field retain the previous behaviour.

The supplied night dashcam images show a narrow red signature on the moving white hatchback, a distinct centre stop strip and a much brighter braking state near the bridge. The older shader put the emitters through several overlapping edge masks and a compressor intended for strong reflections of dipped headlights. A narrow line could lose most of its intensity in a distant camera pixel. The new [lamp shader](../src/rear-optics.js) uses separate sources for running, stopping and indicating. The distinction follows the flat guide and multiple lighting functions of the [HELLA Coluna assembly](https://www.hella.com/soe/en/Products/Product-detail-4957/?pid=1763). Its dimensions and radiometry were not measured from that unit.

Each band is fitted to the car in local metres. The shader estimates its footprint from the screen derivatives of the shell position. A thin strip contributes the overlap with each pixel divided by the pixel width. The centre stop lamp follows the hatch or rear shelf. The van uses vertical rails. Emission enters after the headlight reflection adjustment and before the dirt layer and camera response. The car mesh occludes the lamps. There are no added image overlays or additional geometry passes. The optics are analytic materials on the existing meshes. They do not model internal reflections in a manufactured lens. Buses, trucks and the ego vehicle retain their separate models.

The simulation already holds the brake lamp briefly after the braking request clears with progressive traffic enabled. The old road reflection used only the instantaneous request. The [updated rule](../src/road-response.js) uses the same lamp state as the recorded label and visible lens for the new option. The reference renderer keeps its old response.

## Controlled comparison

The [camera sweep](../tools/rear86.mjs) uses the calibrated front camera at 960 × 512 with fixed exposure. It isolates one vehicle at a time at five centre distances. The [original JPEGs and lossless masks](../evidence/rear86-full.zip) contain the six vehicle models and both settings. The actor ID defines which pixels count. The decoded depth and instance passes remained identical across the four running and braking combinations at each pose. In the front-facing and daytime unlit controls at 6 and 24 m the JPEG bytes matched for all six models.

The [measurement script](../tools/measure86.py) sums the positive excess of red over the stronger of green and blue after subtracting 25 code values. The braking measure sums the change in all three decoded channels where the excess exceeded 25 in either state. A bright LED can raise green and blue after red has saturated. The ratios below are medians over six vehicles, relative to the original lamps. These are digital contrast measurements in encoded images.

| Distance | Running light red excess | Braking brightness change | Pixels brightening by over 80 summed channel values |
|---|---:|---:|---:|
| 6 m | 0.94× | 2.92× | 2.03× |
| 12 m | 1.13× | 2.47× | 1.63× |
| 24 m | 1.52× | 2.67× | 2.34× |
| 40 m | 2.43× | 2.84× | 1.98× |
| 60 m | 12.18× | 3.59× | 5.40× |

Braking brightness change rose in 30 of 30 comparisons, with a median ratio of 2.76×. Running red excess rose in 24 and fell in all six at 6 m. The 60 m baseline contains very few bright pixels, which makes the ratios sensitive to compression. Close up, some highlights look too pale and the Q4 beams still wash out the wagon's white tailgate and number plate. This is a material issue for further work. A lab calibration, human recognition thresholds and a model benefit have yet to be demonstrated.

## Night drive and REFe sensitivity

The [drive](../tools/night86.mjs) used the simulator pilot in Central Boulevard with the traffic speed factor at 0.79. This produces a queue at the second signal. The video spans simulated seconds 8–28 with 201 samples. The Q4 travelled 96.26 m, reaching a minimum 7.02 m centre distance from the wagon, with zero contacts and zero emergency clamps. See the [approach](../evidence/rear86-47.jpg), [braking](../evidence/rear86-135.jpg) and [departure](../evidence/rear86-165.jpg). The minimum ego speed at the light is a separate question from whether the lead vehicle stopped. This is a following and lighting demonstration.

Each sample uses the same scene twice, alternating render order. The [archive](../evidence/rear86-drive.zip) has all front frames and the three other cameras at one-second intervals. The [log](../evidence/rear86-drive.json) contains the observation, lamp state and hashes. All 84 paired depth and instance checks across the four cameras matched. Median time spent in the browser's scene update and four-camera JPEG capture after the first five samples was 34.40 ms for original and 34.45 ms for light guides. Those measurements exclude label export, motion integration and REFe.

[Offline REFe evaluation](../tools/infer86.py) used the local RTX 4060, the small C1 checkpoint, the feedback tracker, and 21 paired observations at one-second intervals. Model responses had no control authority. The [raw results](../evidence/rear86-inference.json) preserve inference times, hashes, candidate indices, paths and normalized commands.

| Runtime | Median for new lamps | Candidate changes from lighting alone | Throttle, brake or coast category changes |
|---|---:|---:|---:|
| Native FP32 | 1,143 ms | 4 / 21 | 0 / 21 |
| Mixed TensorRT graph | 176 ms | 3 / 21 | 0 / 21 |

Neither runtime reached 100 ms. Lighting changed the largest individual normalized command by as much as 0.343 in FP32, even with no change in action category. Comparing **precision alone** with the new lamps, the selected candidate differed once in 21 samples and the largest command difference was 0.0149. No paired raw output hashes matched across precision. This is evidence against exact parity. The sample does not establish a driving score improvement or a safe performance bound. Use the reference path when exact FP32 behaviour matters. No DGX resources were used for this comparison.

## Verification

Run `node tools/review86.mjs` to verify the evidence without launching a model. Run `python tools/measure86.py` with NumPy and Pillow to recompute the JPEG metrics. The second browser pass through the installed build matched [168 files](../evidence/rear86-installed.zip) byte for byte at 6 and 24 m. The [recording tests](../tests/rear86.test.mjs) cover missing settings in old files, split-session mismatch, corrupt data and lamp release timing.

All 335 Node tests passed on both the staged and installed 0.86.0 builds.

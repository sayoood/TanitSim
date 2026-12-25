# Audi Q4 e-tron with the A6 cabin

[Watch the 24-second simulator film](../evidence/TaniWorld-Q4-53.mp4) · [Blender](../evidence/TaniWorld-Q4-53.blend) · [glTF binary](../evidence/TaniWorld-Q4-53.glb) · [Open the pilot recording in Replay](../evidence/Q4-53-Canal.zip)

![Exterior](../evidence/q4-53-studio-front.jpg)

The default car uses the supplied 2022 Q4 e-tron exterior. Press **1** for Drone, **2** for Front and **3** for Cabin. Press **J** to cycle between cockpit, passenger display and road views. **Cameras & drone → Ego vehicle** retains the A6 variants and Concept. An explicit vehicle switch restarts at the selected location. Stop recording or exit replay before switching.

![Cockpit](../evidence/q4-53-cockpit.jpg)

## Construction

Blender imported the [identified USDZ](../evidence/q4-source.json) locally with automatic script execution disabled. The converter kept the supplied exterior, separated the four rotating assemblies, retained non-spinning calipers and removed five interior meshes plus 84 triangles from the duplicate centre mirror. It preserved the tire, brake rotor and plate images. The 34.42 MB browser body has 46 batches and 451,477 triangles. Metallic paint, glass, chrome and lamps use runtime materials. The three A6 camera angles, wheel, displays, live mirrors and windshield effects share a cabin scaled by 0.928, 0.980 and 0.947 along the right, up and back axes. The cabin sits 85 mm higher and 33 mm forward. It is an intentional hybrid. The vehicle model has no articulated human driver.

[Audi's dimensions](https://media.audi.com/is/content/audi/country/fi/assets/mitat/q4-e-tron-2021-dimensions-31136_original.pdf#page=1) set a 4.588 m body length, 2.108 m width across mirrors, 1.632 m height and 2.764 m wheelbase. The rear axle is 1.324 m behind the box centre. The steering, wheel paths, trajectory overlay and low obstacle contact profiles use those offsets. The longitudinal dynamics and bicycle approximation are shared with other vehicles. No instrumented Q4 dynamics calibration was available. The [mesh sections](../evidence/q4-53-profile.json) describe a geometric approximation, including the empty low central section.

The [reloaded GLB](../evidence/q4-53-export.json) has 89 meshes and 612,655 triangles. [Blender reopened the packed file](../evidence/q4-53-blender.json) with four cameras and 14 packed images. The standalone exports are static poses. Dynamic screens, mirrors, indicators, wiper, wet-film refraction and controls run in the simulator. The older optional Avant was built independently. No Sketchfab download was used. [SAM 3D weights](../evidence/sam3d-cache.json) were cached for future asset work. The supplied Q4 geometry required no learned reconstruction.

## Verification

- [Normal launch](../evidence/q4-53-start.json) opened in Drone with the Q4. [Simulated asset failure](../evidence/q4-53-start-retry.json) opened Concept, then loaded the Q4 successfully on retry. Legacy vehicle URLs defer loading the Q4.
- [Night test](../evidence/q4-53-studio-night.jpg) verified amber emission on right front, mirror and rear lenses, braking, rolling and steering. The initial prototype inherited a dark emissive colour and duplicated the central mirror. Both were corrected before the final exports.
- [Installed browser replay](../evidence/q4-53-confirmed.json) recorded 100.81 m to Canal Passage, 269 states and 135 front images. It reopened on all 269 Q4 states after switching cars. Neither cabin nor exterior entered any of 16 calibrated sensor renders. At equal pose, the largest observed per-camera mismatch was 107 of 491,520 pixels and the greatest channel difference was 3 of 255 across the tests. Repeats of one vehicle also showed small differences. The fixed C1 camera rig remains unchanged.
- [Route pilot](../evidence/q4-53-trips.json) reached 19 destinations over 14.979 km with no ego contact or emergency clamps. The film uses five pilot sequences and a parked orbit sampled from the browser. The playback rate is 20 fps. [Motion report](../evidence/q4-53-motion.json).
- [Original REFe on the Q4](../evidence/REFe-nav-q4-pane-side-boulevard-serial53-0-7-trt-graph-fast-ticks6.json) crossed Canal Passage at tick 1,472 without contact in the straight-only trial. The browser replayed 491 states and 984 camera images in three clips. Of 246 replies, none met 100 ms. Median latency was 182.6 ms and the run achieved 0.416× real time including save. Crossing the gate does not require coming to rest.

## Precision and latency experiments

[Prior A6 Sportback results](../evidence/q4-53-prior-precision.json) compare 1,096 recorded observations against the native FP32 path. Full fresh FP16 vision with the FP32 planner produced the same winning proposal 1,068 times, one exactly matching control triplet and zero identical raw tensor outputs. Median peak XY error across each selected 20-point path was 5.2 mm. The 99th percentile was 0.852 m, the worst 2.515 m. A rank margin threshold of 0.0001 would re-evaluate 129 predictions and still miss eight changed winners.

Two offline policies refreshed two cameras per step after filling the four-camera feature cache. The front-first policy refreshed front plus one rotating view, leaving up to 200 ms of stale evidence. The alternating policy refreshed front/left and right/rear on alternating ticks, up to 100 ms stale. Both retained current navigation and ego dynamics. Warm timing starts with available JPEG bytes, includes decode and planner output and excludes capture, HTTP and startup.

| Policy | Median | p95 | Under 100 ms warm | Same winner as FP32 | Worst path error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Front first | 96.24 ms | 101.03 ms | 995/1,090 | 924/1,096 | 5.70 m |
| Alternating | 96.87 ms | 101.54 ms | 959/1,090 | 853/1,096 | 5.87 m |

Both policies stay offline because of stale imagery and trajectory divergence. These pairwise experiments use the original controller and recorded Sportback inputs. They do not measure the new Q4 or the later feedback controller. The independent review scored visual realism and physics 7/10, efficiency 3.5/10, configuration 8/10 and closed-driving evidence 7/10 before the final mirror and indicator fixes.


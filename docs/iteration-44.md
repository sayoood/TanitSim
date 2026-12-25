# Snow on parked vehicles and street furniture

[Compare the two drives](../evidence/TaniWorld-winter-comparison.mp4) · [Watch the revised version](../evidence/TaniWorld-winter-44.mp4) · [Watch the earlier version](../evidence/TaniWorld-winter-43.mp4)

The change is easiest to see through the right-hand camera around six seconds into the film. Snow settles on the upper parts of parked cars, including the roofs, bonnets, boot lids and sloped glass. Windshields vary between vehicles. At night, warm light from nearby lamps reaches the parked vehicles. The benches, bin lids, tree wells and exposed horizontal parts of buildings also pick up snow.

Try **Central Boulevard → Front → Weather & time → Snow**. Use **Drone** for an elevated view. The camera looking to the right in the comparison film was set 2.35 m above the road, aimed 49° right and 11° down, with 66° horizontal field of view. The in-app sensor configuration accepts the same mounting parameters.

| View | Previous | Revised |
| --- | --- | --- |
| Front in heavy snow | [Day](../evidence/curb-43-heavy.jpg) | [Day](../evidence/curb-44-heavy.jpg) |
| Side view of parked cars | [Street](../evidence/curb-43-city-side.jpg) | [Street](../evidence/curb-44-city-side.jpg) |
| Amber street lighting | [Night](../evidence/curb-43-lamp-side.jpg) | [Night](../evidence/curb-44-lamp-side.jpg) |
| Calibrated right camera | [CAM_R0](../evidence/curb-43-city-r.jpg) | [CAM_R0](../evidence/curb-44-city-r.jpg) |

The [film script](../tools/settled-film.mjs) samples simulated time at 20 fps using the built-in route pilot. Both 320-frame films use four separate runs with matching start and end telemetry, zero reported contacts and no emergency clamps. The first shot demonstrates an accelerated slider change from zero to 85% over 3.2 seconds. It illustrates the control, without predicting snowfall rates. The three remaining shots use fixed snow settings. The last lighting correction below affects the low snow levels at night. The night film uses 73% snow, and the same setting was checked again in the final build. [Prior telemetry](../evidence/winter-motion-43.json) and [revised telemetry](../evidence/winter-motion-44.json) record the endpoints. Playback speed gives no estimate of inference latency.

## Geometry and lighting

[NVIDIA's snow accumulation example](https://developer.download.nvidia.com/SDK/9.5/Samples/DEMOS/Direct3D9/src/SnowAccumulation/Docs/SnowAccumulation.pdf) describes using projected depth to estimate surface exposure. I applied that idea locally to each parked vehicle mesh. The [exposure calculation](../src/exposure-grid.js) projects triangles onto a 128 × 256 grid in object coordinates and retains the greatest height per cell. A nine-point estimate at each vertex discounts covered surfaces. All 93 parked vehicles reuse the six results. The stored attribute uses 103,667 bytes before driver copies. That number excludes transient arrays, geometry already resident and material state.

The [surface shader](../src/settled-cover.js) uses slope, exposure, height, an individual vehicle factor and two spatial noise scales to adjust colour, roughness and metallic response. It operates before the lighting stage. Moving vehicles keep their regular finish. Building ledges and street furniture use the slope model without a vehicle grid. The material represents a thin layer on the existing mesh. It does not simulate snow thickness, melt, thermal history, burial or shelter by neighbouring trees. Its appearance is controlled by the weather setting.

## Validation and fixes

The first pass covered side windows too heavily and left green tree wells. It also changed a small number of dry pixels. The revised pass steepens the slope threshold, adds the tree wells and restores the original materials at zero snow. A subsequent run changed 21 depth hashes when replacement materials altered the order of the depth pass. The [map renderer](../src/pixels.js) now retains the original depth material and ordering for these surfaces. Additional lamp lighting on snowy parked vehicles fades in over snow levels 0 to 0.32. At a setting of 0.000001, 35 out of 1,440,000 night pixels had a channel change greater than 12 on an eight-bit scale. Returning to zero restored the entire buffer exactly in this test.

The [browser study](../tools/settled-study.mjs) uses four distinct poses in eight rows. Two rows repeat earlier conditions. Each contains the front view, the oblique detail view and all four 960 × 512 C1 JPEGs. Comparing the [earlier](../evidence/curb-43.json) and [revised](../evidence/curb-44.json) captures gave the following results.

- The 12 dry image pairs matched byte for byte and all 36 snowy pairs changed. Repeating the dry and heavy snow conditions reproduced all six JPEGs for each condition within each build.
- The 32 depth and 32 object-ID digest comparisons matched. Each channel has 16 distinct observations. The raw PNGs for the four cameras at tick 264 are archived for both versions, including [right depth](../evidence/curb-44-city-r-depth.png) and [right IDs](../evidence/curb-44-city-r-instance.png). Independent decoding verified pixel equality and positive depth for actor pixels.
- Camera and navigation packets matched between versions. Observed front-view draw calls and triangle counts matched for every pair. No WebGL error or contact was reported. All 184 regression tests passed, including [exposure and material tests](../tests/exposure-grid.test.mjs).
- The independent review still assigns 10/20 to visual fidelity. Flat black glass, tire contact, repeated shopfronts and the uniform pavement outside the tire paths remain noticeable.

## Driving model sensitivity

The [PC experiment](../tools/settled-plans.py) uses the captured sensor images. It evaluates five snowy observations at four poses and one dry control. All recorded navigation commands are Straight. Left and Right were decoded as alternatives without applying the controls. The data are open-loop observations. The [results](../evidence/curb-plans-44.json) include control values, selected proposals, input hashes and trajectories.

The dry control matched for both engines. In snow the native FP32 planner kept four of five recorded proposal IDs. In the lamp scene the choice changed from 30 to 16. The last predicted point moved 1.553 m closer along the vehicle axis and 0.075 m left, a 1.555 m separation. Braking changed from 8.00% to 9.37%. The night scene combines the snow layer with its local lamp response. These observations cannot establish which plan is better.

Across all 15 commands, including alternative commands, the new native and mixed engines selected identical proposal IDs. No control triple matched exactly. The largest observed planar waypoint difference was 13.63 mm. With the earlier images, one alternate Left changed the proposal and produced a 0.747 m difference. The FP16 vision engine with FP32 planner remains optional. These observations do not support a zero-loss claim.

## Isolated rendering cost

The [paired measurement](../tools/settled-cost.mjs) loaded build 0.44 from the project drive in GPU Chrome on the RTX 4060. It held each pose and weather constant and switched just the snow surface material inside the measurement tab. Each row has 24 pairs in alternating order after five warm-up batches for each option. Display samples averaged six frames with a one-pixel readback per batch at 1600 × 900. Sensor samples included serial JPEG encoding of all four C1 cameras. The [full timing record](../evidence/curb-cost-44.json) excludes the bridge and model.

| Pose and operation | Median without | Median with | Median paired change |
| --- | ---: | ---: | ---: |
| Day front frame | 4.59 ms | 4.67 ms | +0.10 ms |
| Night front frame | 4.58 ms | 4.69 ms | +0.13 ms |
| Day four cameras | 38.15 ms | 37.80 ms | +0.40 ms |
| Night four cameras | 36.35 ms | 36.80 ms | +0.35 ms |

The final column takes the median of within-pair differences. This can have a different sign from the difference between medians. Static results vary with machine load and camera position. Compare the paired results within this experiment. A sustained real-time closed loop including inference remains unproven.

## Reproduction

Run `node tools/settled-study.mjs --disk --before` and then `node tools/settled-study.mjs --disk` with local Chrome and the pinned dependencies. The earlier comparison uses the [archived modules](../tools/avenue-reference.mjs). Both scripts regenerate their named evidence files. The cost test is `node tools/settled-cost.mjs --disk`. The offline model test needs the local P5C C1 checkpoint and the RTX 4060 TensorRT plan. Run `python -B tools/settled-plans.py` in the configured bridge environment. The film script uses the same before flag and requires FFmpeg with libass and libx264.


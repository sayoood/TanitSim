# Audi A6 Sportback e-tron in TaniWorld

[Watch six browser views](../evidence/TaniWorld-A6.mp4) · [Inspect the model](../evidence/TaniWorld-A6.glb) · [Watch REFe drive](../evidence/TaniWorld-REFe-A6.mp4) · [Open the measurements](../evidence/a6-audit.json)

## Driving and replay

Start TaniWorld and refresh the browser if a previous build is open. In **Cameras & drone** or **Simulation settings**, choose **Ego vehicle → Audi A6 e-tron → Load vehicle & restart here**. This resets the location and opens the cockpit. Press **J** to cycle between the dashboard, passenger display and road views. The road angle gives the widest usable sight line ahead. **1** selects drone, **2** front, **3** cabin and **4** sensor. Use **N** to choose a route. The original Concept remains available and is the launch default. The URL option `?vehicle=a6` starts directly in the Audi.

The vehicle is locked while a trip, recording or replay is active. The viewing angle can still change. Open [this built-in pilot recording](../evidence/A6-Canal.zip) in Replay or select all three REFe clips together, [first](../evidence/REFe-nav-sportback-pane-side-boulevard-serial50-0-7-trt-graph-fast-ticks6-1.zip), [second](../evidence/REFe-nav-sportback-pane-side-boulevard-serial50-0-7-trt-graph-fast-ticks6-2.zip) and [third](../evidence/REFe-nav-sportback-pane-side-boulevard-serial50-0-7-trt-graph-fast-ticks6-3.zip). The vehicle follows the archive. Selecting a display angle leaves the saved images unchanged. A replay of the scene uses the current renderer. The individual JPEGs preserve the original captures.

Restart the **REFe** launcher if an older bridge is still running. In Manual, select **C1 · Calibrated**, then open **N → Central Boulevard → Canal Passage → REFe · synchronized**. The tested run used **FP16 + CUDA graph**, 10 Hz, Fast capture, serial JPEGs, 1 GiB and **Weather & time → Vehicle reflections → Streets + windshields**. Use **Native FP32** for reference behavior.

## Reconstruction

![Reference-based 3D cockpit](../evidence/a6-cockpit.jpg)

The two supplied frames show the interior from two angles. They informed the flattened rim, switch panels, four-ring boss, sweep of the dashboard, three screens, virtual mirror and trim. The 3D scene uses custom surfaces, extrusions, rounded sections and independent moving assemblies. Live speed, gear, limit, navigation and trip readings are drawn on the curved display. The road diagram uses the planned route and local road network over schematic blocks. The passenger graphic and climate controls are decorative. These are simulator displays. No charging or battery model was added. No driver anatomy or source-video pixels appear in the model.

The Sportback body is an inference. The second photo's side silhouette suggested this variant. [Audi's published dimensions](https://uploads.audi-mediacenter.com/system/production/car_motorizations/1417/file_en/c010d5c91ba92c82c73824ca8cc55c88dea33f8d/eTD-Audi-A6-Sportback-e-tron-210kW_241029.pdf#page=2) set the 4.928 m length, 2.137 m mirror span, nominal 1.923 m body width, 2.950 m wheelbase and 1.661 / 1.623 m tracks. The chosen 1.467 m roof height is inside the published range. The nominal mirror span includes the modeled camera pods. The dashboard follows [Audi's interior description](https://uploads.audi-mediacenter.com/system/production/uploaded_files/33104/file/a502d739a678875e3e1e9a608ed61d0d35cc1432/241106_Basisinformation_Audi_A6_e_tron_EN.pdf?1732266596=&disposition=attachment#page=35). [Exterior reference photography](https://autofilou.at/2025-audi-a6-e-tron-avant-sportback-s6-test-review-sitzprobe/) informed the taper, lamps and rear fascia.

[Front](../evidence/a6-front.jpg) · [Profile](../evidence/a6-side.jpg) · [Rear](../evidence/a6-rear.jpg) · [Driver](../evidence/a6-driver.jpg) · [Passenger](../evidence/a6-display.jpg) · [Wet glass](../evidence/a6-rain.jpg) · [Night](../evidence/a6-night.jpg)

The [export check](../evidence/a6-export.json) loaded the GLB back in Three.js, checked finite vertex positions, named wheels and steering assembly and measured 4.928 × 2.137 × 1.467 m after transforms. The 79 mesh objects contain 219,884 triangles. The GLB is a rest pose, with dark mirror screens and a static instrument display. The interactive version builds its articulated assemblies only when selected. The rotating wheels, steering, brake and indicator response, moving wiper and rendered mirrors run inside the simulator. The exterior glass is still opaque in this revision and the body ends look too uniform. This is a visual and kinematic reconstruction with estimated seat and camera positions. OEM CAD, measured optical calibration, real Audi driving dynamics and fidelity to unseen surfaces are unverified.

## Contact, controls and route results

The vehicle centre is halfway between axles. Yaw rate is speed times the tangent of road-wheel angle divided by wheelbase. The simulator integrates the rear axle, then offsets the centre. Actor collision checks use the vehicle-specific rectangle. Low Orchard curbs use [sections cut from the assembled car](../evidence/a6-profile.json), computed by clipping triangles at 138, 139 and 147.5 mm and taking convex hulls. Tyre envelopes account for rotation and steer. The curved approach formerly stopped at tick 1351 because the full-width box overlapped a low splitter. The independent reviewer found six false box overlaps on the Mill Road drive. Section checks kept the path clear and the regression still rejects a true tyre overlap. The sweep remains approximate.

- [19 default traffic drives](../evidence/a6-traffic.json) arrived over 14.979 km with zero reported contacts or emergency clamps. Maximum route error was 1.745 m, peak deceleration 6.45 m/s². These were built-in pilot drives.
- [Installed browser test](../evidence/a6-confirmed.json) drove 100.81 m, stopped 0.187 m before the target, switched back to Concept and restored the Audi through replay. It opened 269 state rows and 135 front JPEGs. The optional REFe status poll was offline during this independent simulator-driver test.
- The calibrated C1 rig excluded ego in all 16 checked sensor passes. Repeated equal-pose renders sometimes differed slightly. Across two installed pairs per view the maximum changed area was 107 of 491,520 pixels and the maximum absolute difference was 3 channel levels. JPEG byte identity is not guaranteed.

## REFe verification

[The four camera mosaic](../evidence/TaniWorld-REFe-A6.mp4) plays at simulation speed. It is assembled from the actual saved JPEGs. A first experiment still used the old pursuit gain. Independent review caught the mismatch. The current native and mixed trackers use the Audi wheelbase for steering and leave model tensors unchanged. The command at the sixth waypoint uses the negative arctangent of two wheelbases times lateral offset over squared range, with a 3 m² range floor, 0.57 rad normalization and ±0.78 clipping. The bridge checks the optional wheelbase field. Old C1 responses that omit the Audi wheelbase are rejected when driving this car.

[The corrected PC run](../evidence/REFe-nav-sportback-pane-side-boulevard-serial50-0-7-trt-graph-fast-ticks6.json) received 248 real synchronized responses on the RTX 4060. It crossed the gate 0.728 m left of centre at 7.18 m/s. All three archives reopened. The controller reproduced all 496 stored states to within 1.6 × 10⁻¹⁴ m from the commands. There were 992 calibrated camera images, zero logged contacts and zero clamps. All navigation instructions were straight. Gate crossing does not imply a stop. The 24.77 simulated seconds took 60.43 seconds through saving, or 0.410× real time. Dispatch-to-response median was 183.1 ms, p95 192.8 ms and 0 of 248 met 100 ms.

The [paired precision audit](../evidence/route-audit-50-sportback.json) reproduced the recorded TensorRT output for every observation and evaluated the verified FP32 model on those same observations. The selected index matched 243 of 248 times. Ticks 102, 192, 636, 672 and 1008 differed. Maximum path separation per prediction had median 3.28 mm, p95 12.45 mm and maximum 2.891 m. The peak absolute normalized control difference was 0.0610. No control triple or raw output was exactly equal. This is an open-loop comparison on the recorded sequence. Zero loss and 10 Hz wall-time operation remain unmet.

[Browser timing](../evidence/a6-cost.json) on the installed build used 180 steps per view, a one-pixel readback every six frames and a 1600 × 900 Balanced viewport. Mean throughput was 75.1 frames/s for the road angle, 75.2 for the cockpit, 89.7 facing the passenger display and 184.4 for drone. These are short, uncapped simulation and render measurements with no inference, recording, browser presentation or UI update cost. Each visible mirror adds a scene pass.

## Traffic-car glass

A separate experiment used fixed poses from an earlier Concept drive. Six traffic car models gain moving windshield reflections with a fitted glazing boundary, view-dependent Fresnel response and simplified silhouettes for seats and cabin features. These approximations in the traffic-car shader still lack modeled interiors. Existing depth and instance samples stay tied to each car's mesh. The [installed repeat](../evidence/pane-50-confirm.json) reproduced all 32 calibrated images in each condition. [The pixel comparison](../evidence/pane-50-deltas.json) found changes in all 28 daytime sensor images and none of four at night. [Paired plans](../evidence/pane-50-plans.json) retained 8 of 8 straight indices per engine. One hypothetical left command changed the mixed selection with a peak 5.44 m separation. The setting is optional. [Timing measurements](../evidence/pane-cost-50.json) cover only the tested poses.

## Independent review and reproduction

The reviewer verified the exported mesh, sampled wheel sections, three Orchard exits, pilot recording, and traffic glass study. The reviewer lacked the original two reference photos. No numeric photo-match score is claimed. Cumulative rubric 80/100 with prior endurance credit, 72.5/100 without it. Visual fidelity remains 10/20. The major gaps are dark cabin surfaces, flat-looking opaque glazing, body details, synthetic city repetition and behavior outside the tested routes. The output is unsuitable as a validated substitute for real automotive data.

Use project dependencies and a local browser. The last three commands require the configured private C1 model and compatible PC engine.

```text
npm test
node tools/a6-look.mjs --disk
node tools/a6-profile.mjs --disk
node tools/a6-export.mjs --disk
node tools/a6-demo.mjs --disk
node tools/a6-film.mjs --disk
node tools/a6-cost.mjs --disk
node tools/trips.mjs --audi --file=evidence/a6-traffic.json
node tools/pane-study.mjs --disk --verify
node tools/a6-audit.mjs --audit
node tools/drive-a6.mjs
python -B tools/pane-plans.py
node tools/trip-refe.mjs 0 7 410 --disk --revision=50 --audi --windshields --fast --engine=trt-graph --ticks=6
python -B tools/route-audit.py sportback
```

